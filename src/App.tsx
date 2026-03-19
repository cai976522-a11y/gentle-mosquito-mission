/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Timer, Trophy, Play, RefreshCw, Hand, Home } from 'lucide-react';
import confetti from 'canvas-confetti';

// --- Types ---
type MosquitoType = 'hakka' | 'normal';

interface MosquitoData {
  id: number;
  type: MosquitoType;
  x: number;
  y: number;
  angle: number;
  speed: number;
  isDead: boolean;
  isFlashing?: boolean;
}

// --- Constants ---
const GAME_DURATION = 60;
const INITIAL_MOSQUITO_COUNT = 15;
const HAKKA_PROBABILITY = 0.2; // Base probability reduced from 0.3
const MVP_THRESHOLD = 30;

// --- Components ---

interface MosquitoProps {
  key?: React.Key;
  data: MosquitoData;
  onHit: (id: number, type: MosquitoType) => void;
}

const Mosquito = ({ data, onHit }: MosquitoProps) => {
  const isMovingLeft = Math.cos(data.angle * Math.PI / 180) < 0;
  // Gentle (hakka) flips when moving left, Normal flips when moving right
  const shouldFlip = (data.type === 'hakka' && isMovingLeft) || (data.type === 'normal' && !isMovingLeft);

  return (
    <motion.div
      style={{
        position: 'absolute',
        left: `${data.x}%`,
        top: `${data.y}%`,
        transform: `translate(-50%, -50%) rotate(${data.angle}deg)`,
        cursor: 'none',
        zIndex: data.isDead ? 0 : 10,
      }}
      initial={{ scale: 0 }}
      animate={{ 
        scale: data.isDead ? 0 : 1,
        opacity: data.isDead ? 0 : 1,
      }}
      transition={{ duration: 0.2 }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onHit(data.id, data.type);
      }}
      // Expand invisible hit area: from w-16 (64px) to w-32 (128px)
      className="w-32 h-32 flex items-center justify-center select-none"
    >
      <motion.img 
        src={data.type === 'hakka' ? '/hakka.png' : '/normal.png'} 
        alt={data.type}
        className={`${data.type === 'hakka' ? 'w-16 h-16' : 'w-12 h-12'} object-contain drop-shadow-sm pointer-events-none transition-transform duration-300`}
        style={{ transform: shouldFlip ? 'scaleX(-1)' : 'scaleX(1)' }}
        animate={data.isFlashing ? { 
          opacity: [1, 0, 1, 0, 1, 0, 1],
        } : { opacity: 1 }}
        transition={{ duration: 1, ease: "linear" }}
        referrerPolicy="no-referrer"
      />
    </motion.div>
  );
};

export default function App() {
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'RESULT' | 'ABOUT'>('START');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [mosquitoes, setMosquitoes] = useState<MosquitoData[]>([]);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isSlapping, setIsSlapping] = useState(false);
  
  const gameAreaRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number>(null);

  // --- Game Logic ---

  const spawnMosquito = useCallback((id: number, forceType?: MosquitoType): MosquitoData => {
    // Probability starts at 0.15 and scales down to 0.02 at the end
    const currentProb = 0.02 + (0.13 * (timeLeft / GAME_DURATION));
    const type: MosquitoType = forceType || (Math.random() < currentProb ? 'hakka' : 'normal');
    return {
      id,
      type,
      x: Math.random() * 90 + 5,
      y: Math.random() * 90 + 5,
      angle: Math.random() * 360,
      speed: Math.random() * 0.4 + 0.2, // Slightly reduced max speed for consistency
      isDead: false,
    };
  }, [timeLeft]);

  const startGame = () => {
    setScore(0);
    setTimeLeft(GAME_DURATION);
    setGameState('PLAYING');
    const initial = Array.from({ length: INITIAL_MOSQUITO_COUNT }, (_, i) => spawnMosquito(i));
    setMosquitoes(initial);
  };

  const previewMVP = () => {
    setScore(99);
    setTimeLeft(0);
    setGameState('RESULT');
    confetti({
      particleCount: 150,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  const handleHit = (id: number, type: MosquitoType) => {
    setIsSlapping(true);
    setTimeout(() => setIsSlapping(false), 100);

    if (type === 'normal') {
      setScore(s => s + 1);
      
      // All slapped gray mosquitoes turn into pink ones
      setMosquitoes(prev => {
        return prev.map(m => 
          m.id === id ? { ...m, type: 'hakka', angle: m.angle + (Math.random() - 0.5) * 60 } : m
        );
      });
      
      // Spawn a new normal one. As time runs out, spawn more aggressively.
      const spawnCount = timeLeft < 20 ? 2 : 1;
      
      for (let i = 0; i < spawnCount; i++) {
        setTimeout(() => {
          setMosquitoes(prev => {
            return [...prev, spawnMosquito(Date.now() + i, 'normal')];
          });
        }, 500 + (i * 200));
      }
    } else {
      // Hit Gentle mosquito - it gets scared and flies away faster
      setScore(s => Math.max(0, s - 1));
      let originalSpeed = 0;
      setMosquitoes(prev => prev.map(m => {
        if (m.id === id) {
          originalSpeed = m.speed;
          return { ...m, speed: m.speed * 1.5, angle: m.angle + 180, isFlashing: true };
        }
        return m;
      }));
      
      // Stop flashing and return to normal speed after animation
      setTimeout(() => {
        setMosquitoes(prev => prev.map(m => m.id === id ? { ...m, isFlashing: false, speed: originalSpeed } : m));
      }, 1000);
    }
  };

  // --- Animation Loop for Movement ---
  const updateMosquitoes = useCallback(() => {
    setMosquitoes(prev => prev.map(m => {
      if (m.isDead) return m;

      // Random movement logic
      let newX = m.x + Math.cos(m.angle * Math.PI / 180) * m.speed;
      let newY = m.y + Math.sin(m.angle * Math.PI / 180) * m.speed;
      let newAngle = m.angle;

      // Bounce off walls
      if (newX < 0 || newX > 100) {
        newAngle = 180 - newAngle;
        newX = Math.max(0, Math.min(100, newX));
      }
      if (newY < 0 || newY > 100) {
        newAngle = -newAngle;
        newY = Math.max(0, Math.min(100, newY));
      }

      // Occasional random turn
      if (Math.random() < 0.02) {
        newAngle += (Math.random() - 0.5) * 40;
      }

      return { ...m, x: newX, y: newY, angle: newAngle };
    }));
    requestRef.current = requestAnimationFrame(updateMosquitoes);
  }, []);

  useEffect(() => {
    if (gameState === 'PLAYING') {
      requestRef.current = requestAnimationFrame(updateMosquitoes);
    } else {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState, updateMosquitoes]);

  // --- Timer ---
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (gameState === 'PLAYING') {
      timer = setInterval(() => {
        setTimeLeft(t => {
          if (t <= 0) return 0;
          return t - 1;
        });
      }, 833.33); // 60 ticks in 50 seconds
    }
    return () => clearInterval(timer);
  }, [gameState]);

  // Handle Game Over
  useEffect(() => {
    if (timeLeft === 0 && gameState === 'PLAYING') {
      setGameState('RESULT');
      if (score >= MVP_THRESHOLD) {
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 }
        });
      }
    }
  }, [timeLeft, gameState, score]);

  // --- Mouse Tracking ---
  const handleMouseMove = (e: React.MouseEvent) => {
    if (gameAreaRef.current) {
      const rect = gameAreaRef.current.getBoundingClientRect();
      setMousePos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  return (
    <div className="h-screen w-screen bg-[#ffe6f3] font-hand text-brand-brown overflow-hidden flex flex-col items-center p-4">
      
      {/* Game Header - Fixed Height */}
      <div className="w-full max-w-6xl flex-none flex justify-between items-center mb-4 px-4">
        <div className="flex items-center gap-4">
          <div className="bg-white/80 backdrop-blur-sm px-6 py-3 rounded-2xl shadow-md border border-white/20 flex items-center gap-3">
            <Timer className="w-6 h-6 text-pink-500" />
            <span className="font-bold text-2xl font-bold">{timeLeft}s</span>
          </div>
          <div className="bg-white/80 backdrop-blur-sm px-6 py-3 rounded-2xl shadow-md border border-white/20 flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-500" />
            <span className="font-bold text-2xl font-bold">{score}</span>
          </div>
        </div>
        <motion.div 
          className="h-24"
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        >
          <img src="/logo.png" alt="Gentle Mosquito" className="h-full object-contain drop-shadow-[0_10px_20px_rgba(255,182,193,0.5)]" referrerPolicy="no-referrer" />
        </motion.div>
      </div>

      {/* Main Game Area Container - Flexible Height */}
      <div className="flex-1 w-full max-w-6xl min-h-0 flex items-end justify-center">
        <div 
          ref={gameAreaRef}
          onMouseMove={handleMouseMove}
          onMouseDown={() => setIsSlapping(true)}
          onMouseUp={() => setIsSlapping(false)}
          className={`relative w-full h-full max-h-full aspect-[16/11] bg-white rounded-[40px] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.2)] border-[12px] border-white overflow-hidden ${gameState === 'ABOUT' ? 'cursor-auto' : 'cursor-none'}`}
          style={{
            backgroundImage: 'url(/background.png)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            imageRendering: 'auto',
          }}
        >
        <AnimatePresence>
          {gameState === 'START' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#ddf2f3] px-4"
            >
              <motion.div
                animate={{ y: [0, -10, 0], rotate: [0, 5, -5, 0] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                className="w-48 h-48 mb-8 flex items-center justify-center"
              >
                <img src="/hakka.png" alt="Gentle IP" className="w-full h-full object-contain drop-shadow-2xl" referrerPolicy="no-referrer" />
              </motion.div>
              <h2 className="text-5xl font-bold mb-4 text-center font-hand tracking-tight">Gentle Mosquito Mission</h2>
              <p className="text-brand-brown mb-2 text-center font-bold whitespace-nowrap">
                Try your best to slap as many Grey Mosquitoes as possible in 1 minute!
              </p>
              <div className="flex gap-8 mb-8 text-brand-brown text-sm font-bold">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-slate-400 rounded-full" />
                  <span>One click to slap Grey Mosquito (+1pt)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-[#fdd3fe] rounded-full" />
                  <span>Accidently hit Gentle Mosquito （-1pt)</span>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-4">
                <button 
                  onClick={startGame}
                  className="group relative px-8 py-4 bg-[#141414] text-white rounded-full font-normal text-xl flex items-center gap-3 hover:scale-105 transition-transform active:scale-95"
                >
                  <Play className="w-6 h-6 fill-current" />
                  Start Game
                  <div className="absolute -inset-1 bg-pink-500 rounded-full blur opacity-20 group-hover:opacity-40 transition-opacity" />
                </button>
                <button 
                  onClick={() => setGameState('ABOUT')}
                  className="px-6 py-4 border-2 border-slate-200 text-brand-brown rounded-full font-normal text-lg hover:bg-slate-50 transition-colors active:scale-95"
                >
                  Mosquito Story
                </button>
              </div>
            </motion.div>
          )}

          {gameState === 'ABOUT' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black"
            >
              <video 
                src="/about.mp4" 
                autoPlay 
                controls 
                className="w-full h-full object-contain"
                onEnded={() => setGameState('START')}
              >
                Your browser does not support the video tag.
              </video>
              <button 
                onClick={() => setGameState('START')}
                className="absolute top-4 right-4 p-2 bg-white/20 hover:bg-white/40 rounded-full text-white transition-colors z-30"
              >
                <Home className="w-6 h-6" />
              </button>
            </motion.div>
          )}

          {gameState === 'PLAYING' && (
            <div className="absolute inset-0">
              {mosquitoes.map(m => (
                <Mosquito key={m.id} data={m} onHit={handleHit} />
              ))}
            </div>
          )}

          {gameState === 'RESULT' && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute inset-0 z-20 flex items-center justify-center bg-white"
            >
              <div className="flex items-center justify-center gap-16 px-12 relative -left-8">
                {/* Left Column: Larger Video */}
                <div className="w-80 h-80 flex items-center justify-center overflow-hidden">
                  <video 
                    src={
                      score >= MVP_THRESHOLD 
                        ? "/mvp_30_plus.mp4" 
                        : score >= 10 
                          ? "/mvp_10_30.mp4" 
                          : "/mvp_0_10.mp4"
                    } 
                    autoPlay 
                    loop 
                    muted 
                    playsInline
                    className="w-full h-full object-contain mix-blend-multiply contrast-[1.1] brightness-[1.05]"
                    style={{
                      maskImage: 'radial-gradient(circle, black 60%, transparent 95%)',
                      WebkitMaskImage: 'radial-gradient(circle, black 60%, transparent 95%)'
                    }}
                  />
                </div>

                {/* Right Column: Score and Buttons */}
                <div className="flex flex-col items-center gap-10 min-w-[280px]">
                  <div className="text-center">
                    {score >= MVP_THRESHOLD ? (
                      <h2 className="text-5xl font-black mb-4 text-pink-500 font-bold">Awesome!</h2>
                    ) : score >= 10 ? (
                      <h2 className="text-4xl font-black mb-4 text-brand-brown font-bold">You're getting there!</h2>
                    ) : (
                      <h2 className="text-5xl font-black mb-4 font-bold">Game Over</h2>
                    )}
                    
                    <div className="mt-2">
                      <p className="text-brand-brown uppercase tracking-widest text-xs font-bold mb-1">Final Score</p>
                      <p className="text-8xl font-black font-bold leading-none">{score}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 w-full">
                    <button 
                      onClick={startGame}
                      className="w-full px-8 py-4 bg-[#141414] text-white rounded-full font-bold text-xl flex items-center justify-center gap-3 hover:scale-105 transition-transform active:scale-95 shadow-lg"
                    >
                      <RefreshCw className="w-6 h-6" />
                      Play Again
                    </button>
                    <button 
                      onClick={() => setGameState('START')}
                      className="w-full px-8 py-4 border-2 border-slate-200 text-brand-brown rounded-full font-bold text-lg flex items-center justify-center gap-3 hover:bg-slate-50 transition-all active:scale-95"
                    >
                      <Home className="w-6 h-6" />
                      Back to Home
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Custom Hand Cursor */}
        {gameState !== 'ABOUT' && (
          <motion.div
            className="pointer-events-none absolute z-50"
            animate={{
              x: mousePos.x,
              y: mousePos.y,
              scale: isSlapping ? 0.8 : 1,
              rotate: isSlapping ? -15 : 0,
            }}
            transition={{ type: 'spring', damping: 30, stiffness: 500, mass: 0.5 }}
            // Calibrated offset: -64, -64 to center the 128px (w-32) image on the cursor
            style={{ x: -64, y: -64 }}
          >
            <div className="relative">
              <img 
                src={isSlapping ? '/hand_slap.png' : '/hand_open.png'} 
                alt="cursor" 
                className="w-32 h-32 object-contain drop-shadow-2xl" 
                referrerPolicy="no-referrer"
              />
              {isSlapping && (
                <motion.div
                  initial={{ scale: 0, opacity: 0.8 }}
                  animate={{ scale: 2.5, opacity: 0 }}
                  className="absolute inset-0 border-8 border-pink-400/30 rounded-full"
                />
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>

      {/* Footer / Instructions - Fixed Height */}
      <div className="flex-none h-10 mt-4 pb-2 text-brand-brown text-sm font-bold flex gap-8 items-center justify-center">
        {(gameState === 'PLAYING' || gameState === 'RESULT') && (
          <>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-slate-400 rounded-full" />
              <span>One click to slap Grey Mosquito (+1pt)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-[#fdd3fe] rounded-full" />
              <span>Accidently hit Gentle Mosquito （-1pt)</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
