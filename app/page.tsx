'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, Users, Award, RefreshCw, Calendar, ListTodo, Plus, Trash2, 
  Check, AlertTriangle, Sparkles, Flame, User, ArrowRight,
  TrendingUp, Activity, HelpCircle, ChevronRight, Swords, UserCheck
} from 'lucide-react';

// Type declarations
interface Match {
  id: string;
  round: number;
  player1: string;
  player2: string;
  player1Score: number | null;
  player2Score: number | null;
  isCompleted: boolean;
}

interface ParticipantStats {
  name: string;
  played: number;
  wins: number;
  losses: number;
  points: number;
  scored: number;
  conceded: number;
  performanceRate: number;
}

const getPerformanceRate = (scored: number, conceded: number): number => {
  if (conceded === 0) {
    return scored > 0 ? scored / 0.0001 : 1.0;
  }
  return scored / conceded;
};

export default function TournamentPage() {
  const [mounted, setMounted] = useState(false);
  
  // App Core State
  const [participants, setParticipants] = useState<string[]>([]);
  const [newParticipant, setNewParticipant] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [finalMatch, setFinalMatch] = useState<Match | null>(null);
  const [tournamentStatus, setTournamentStatus] = useState<"SETUP" | "LEAGUE" | "FINAL" | "CHAMPION">("SETUP");
  const [champion, setChampion] = useState<string | null>(null);
  
  // UI Helpers
  const [matchErrors, setMatchErrors] = useState<{ [matchId: string]: string }>({});
  const [finalMatchError, setFinalMatchError] = useState<string | null>(null);
  const [activeRoundTab, setActiveRoundTab] = useState<number>(1);
  const [fixtureFilter, setFixtureFilter] = useState<"ALL" | "PENDING" | "COMPLETED">("ALL");

  // Load from LocalStorage on mount
  useEffect(() => {
    setTimeout(() => {
      setMounted(true);
      try {
        const savedParticipants = localStorage.getItem("apex_participants");
        const savedMatches = localStorage.getItem("apex_matches");
        const savedFinalMatch = localStorage.getItem("apex_final_match");
        const savedStatus = localStorage.getItem("apex_status") as any;
        const savedChampion = localStorage.getItem("apex_champion");

        if (savedParticipants) setParticipants(JSON.parse(savedParticipants));
        if (savedMatches) setMatches(JSON.parse(savedMatches));
        if (savedFinalMatch) setFinalMatch(JSON.parse(savedFinalMatch));
        if (savedStatus) setTournamentStatus(savedStatus);
        if (savedChampion) setChampion(savedChampion);
      } catch (e) {
        console.error("Failed to restore state", e);
      }
    }, 0);
  }, []);

  // Save to LocalStorage on state changes
  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem("apex_participants", JSON.stringify(participants));
      localStorage.setItem("apex_matches", JSON.stringify(matches));
      localStorage.setItem("apex_final_match", JSON.stringify(finalMatch));
      localStorage.setItem("apex_status", tournamentStatus);
      localStorage.setItem("apex_champion", champion || "");
    } catch (e) {
      console.error("Failed to save state", e);
    }
  }, [participants, matches, finalMatch, tournamentStatus, champion, mounted]);

  // Recalculates stats
  const calculateStats = (): ParticipantStats[] => {
    // Initialize base stats
    const statsMap: { [name: string]: ParticipantStats } = {};
    participants.forEach(p => {
      statsMap[p] = {
        name: p,
        played: 0,
        wins: 0,
        losses: 0,
        points: 0,
        scored: 0,
        conceded: 0,
        performanceRate: 1.0
      };
    });

    // Process all completed league matches
    matches.forEach(m => {
      if (!m.isCompleted || m.player1Score === null || m.player2Score === null) return;

      const p1 = m.player1;
      const p2 = m.player2;
      const s1 = m.player1Score;
      const s2 = m.player2Score;

      if (statsMap[p1]) {
        statsMap[p1].played += 1;
        statsMap[p1].scored += s1;
        statsMap[p1].conceded += s2;
        if (s1 > s2) {
          statsMap[p1].wins += 1;
          statsMap[p1].points += 2;
        } else {
          statsMap[p1].losses += 1;
        }
      }

      if (statsMap[p2]) {
        statsMap[p2].played += 1;
        statsMap[p2].scored += s2;
        statsMap[p2].conceded += s1;
        if (s2 > s1) {
          statsMap[p2].wins += 1;
          statsMap[p2].points += 2;
        } else {
          statsMap[p2].losses += 1;
        }
      }
    });

    // Update performance rates
    const statsList = Object.values(statsMap);
    statsList.forEach(s => {
      s.performanceRate = getPerformanceRate(s.scored, s.conceded);
    });

    // Sort according to tiebreaker priority rules:
    // 1. Higher points
    // 2. Higher performance rate
    // 3. Higher total points scored
    // 4. Head-to-head winner (if applicable)
    // 5. Alphabetical order if still tied
    return statsList.sort((a, b) => {
      // 1. Points
      if (b.points !== a.points) {
        return b.points - a.points;
      }

      // 2. Performance Rate
      if (Math.abs(b.performanceRate - a.performanceRate) > 1e-9) {
        return b.performanceRate - a.performanceRate;
      }

      // 3. Total Points Scored
      if (b.scored !== a.scored) {
        return b.scored - a.scored;
      }

      // 4. Head-to-head Winner Lookup
      const directMatch = matches.find(m => 
        (m.player1 === a.name && m.player2 === b.name) ||
        (m.player1 === b.name && m.player2 === a.name)
      );
      if (directMatch && directMatch.isCompleted && directMatch.player1Score !== null && directMatch.player2Score !== null) {
        const isP1_A = directMatch.player1 === a.name;
        const scoreA = isP1_A ? directMatch.player1Score : directMatch.player2Score;
        const scoreB = isP1_A ? directMatch.player2Score : directMatch.player1Score;
        if (scoreA > scoreB) return -1;
        if (scoreB > scoreA) return 1;
      }

      // 5. Alphabetical Order
      return a.name.localeCompare(b.name);
    });
  };

  const standings = calculateStats();
  const totalRounds = participants.length % 2 === 0 ? participants.length - 1 : participants.length;

  // Add Participant Actions
  const handleAddParticipant = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = newParticipant.trim();
    if (!cleanName) return;
    
    if (participants.map(p => p.toLowerCase()).includes(cleanName.toLowerCase())) {
      alert("A participant with this name or team already exists!");
      return;
    }

    setParticipants([...participants, cleanName]);
    setNewParticipant("");
  };

  const handleRemoveParticipant = (index: number) => {
    const updated = [...participants];
    updated.splice(index, 1);
    setParticipants(updated);
  };

  // Seeding sample players for quick-evaluation
  const handleQuickSeed = (count: number) => {
    const starPlayers = [
      "Ma Long 🇨🇳", 
      "Fan Zhendong 🇨🇳", 
      "Felix Lebrun 🇫🇷", 
      "Hugo Calderano 🇧🇷", 
      "Timo Boll 🇩🇪", 
      "Tomokazu Harimoto 🇯🇵",
      "Moregardh 🇸🇪",
      "Shunsuke Togami 🇯🇵"
    ];
    const sliced = starPlayers.slice(0, count);
    setParticipants(sliced);
  };

  // Circle Scheduling Algorithm for Round-Robin
  const handleGenerateSchedule = () => {
    if (participants.length < 3) {
      alert("A minimum of 3 participants is required to generate a tournament!");
      return;
    }

    const list = [...participants];
    const isOdd = list.length % 2 !== 0;
    if (isOdd) {
      list.push("BYE");
    }

    const numPlayers = list.length;
    const numRounds = numPlayers - 1;
    const generatedMatches: Match[] = [];
    let matchIdCounter = 1;

    // Rotation list keeps index 0 stationary
    const rotation = [...list];

    for (let round = 1; round <= numRounds; round++) {
      for (let i = 0; i < numPlayers / 2; i++) {
        const p1 = rotation[i];
        const p2 = rotation[numPlayers - 1 - i];

        // Skip bye rounds (don't generate matches with BYE)
        if (p1 === "BYE" || p2 === "BYE") {
          continue;
        }

        generatedMatches.push({
          id: `match-${matchIdCounter++}`,
          round: round,
          player1: p1,
          player2: p2,
          player1Score: null,
          player2Score: null,
          isCompleted: false,
        });
      }

      // Perform cyclic rotation for match pairings
      const lastElement = rotation[rotation.length - 1];
      for (let k = rotation.length - 1; k > 1; k--) {
        rotation[k] = rotation[k - 1];
      }
      rotation[1] = lastElement;
    }

    setMatches(generatedMatches);
    setTournamentStatus("LEAGUE");
    setActiveRoundTab(1);
    setMatchErrors({});
    setFinalMatch(null);
    setFinalMatchError(null);
    setChampion(null);
  };

  // Update Temp Match Score Change
  const handleScoreChange = (matchId: string, player: 1 | 2, value: string) => {
    const numericValue = value === "" ? null : parseInt(value, 10);
    setMatches(prev => prev.map(m => {
      if (m.id === matchId) {
        return {
          ...m,
          player1Score: player === 1 ? numericValue : m.player1Score,
          player2Score: player === 2 ? numericValue : m.player2Score,
        };
      }
      return m;
    }));

    // Clear error message if user changes score values
    if (matchErrors[matchId]) {
      setMatchErrors(prev => {
        const updated = { ...prev };
        delete updated[matchId];
        return updated;
      });
    }
  };

  // Save specific League Match Result
  const handleSaveMatchResult = (matchId: string) => {
    const targetMatch = matches.find(m => m.id === matchId);
    if (!targetMatch) return;

    const s1 = targetMatch.player1Score;
    const s2 = targetMatch.player2Score;

    if (s1 === null || s2 === null || isNaN(s1) || isNaN(s2)) {
      setMatchErrors(prev => ({
        ...prev,
        [matchId]: "Please enter both scores before saving."
      }));
      return;
    }

    if (s1 < 0 || s2 < 0) {
      setMatchErrors(prev => ({
        ...prev,
        [matchId]: "Scores cannot be negative."
      }));
      return;
    }

    if (s1 === s2) {
      setMatchErrors(prev => ({
        ...prev,
        [matchId]: "Draw is not allowed. Please enter different scores."
      }));
      return;
    }

    // Success - commit score save
    setMatches(prev => prev.map(m => {
      if (m.id === matchId) {
        return { ...m, isCompleted: true };
      }
      return m;
    }));

    // Alert notification banner or visual transition helper. Let's do it inside the render
  };

  // Check if everything in the league completes to initiate final automatically
  useEffect(() => {
    if (tournamentStatus === "LEAGUE" && matches.length > 0) {
      const allCompleted = matches.every(m => m.isCompleted);
      if (allCompleted) {
        // Calculate finished standings
        const sortedStandings = calculateStats();
        if (sortedStandings.length >= 2) {
          const finalist1 = sortedStandings[0].name;
          const finalist2 = sortedStandings[1].name;

          setTimeout(() => {
            setFinalMatch({
              id: "final-match-id",
              round: totalRounds + 1, // Finalist round count
              player1: finalist1,
              player2: finalist2,
              player1Score: null,
              player2Score: null,
              isCompleted: false,
            });
            setTournamentStatus("FINAL");
          }, 0);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, tournamentStatus, totalRounds]);

  // Handle Final Score changes
  const handleFinalScoreChange = (player: 1 | 2, value: string) => {
    const numericValue = value === "" ? null : parseInt(value, 10);
    setFinalMatch(prev => {
      if (!prev) return null;
      return {
        ...prev,
        player1Score: player === 1 ? numericValue : prev.player1Score,
        player2Score: player === 2 ? numericValue : prev.player2Score,
      };
    });
    setFinalMatchError(null);
  };

  // Save Final Match Result and trigger Champion Coronation
  const handleSaveFinalMatch = () => {
    if (!finalMatch) return;

    const s1 = finalMatch.player1Score;
    const s2 = finalMatch.player2Score;

    if (s1 === null || s2 === null || isNaN(s1) || isNaN(s2)) {
      setFinalMatchError("Please enter both scores for the Championship Final.");
      return;
    }

    if (s1 < 0 || s2 < 0) {
      setFinalMatchError("Scores cannot be negative.");
      return;
    }

    if (s1 === s2) {
      setFinalMatchError("Draw is not allowed. Please enter different scores.");
      return;
    }

    const winner = s1 > s2 ? finalMatch.player1 : finalMatch.player2;

    setFinalMatch(prev => prev ? { ...prev, isCompleted: true } : null);
    setChampion(winner);
    setTournamentStatus("CHAMPION");
  };

  // Reset Tournament
  const handleResetTournament = (fullReset = false) => {
    if (window.confirm(fullReset ? "Are you sure you want to completely clear and reset everything?" : "Are you sure you want to reset current schedule and results?")) {
      if (fullReset) {
        setParticipants([]);
        setMatches([]);
        setFinalMatch(null);
        setTournamentStatus("SETUP");
        setChampion(null);
        setMatchErrors({});
        setFinalMatchError(null);
        setNewParticipant("");
        localStorage.clear();
      } else {
        setMatches([]);
        setFinalMatch(null);
        setTournamentStatus("SETUP");
        setChampion(null);
        setMatchErrors({});
        setFinalMatchError(null);
      }
    }
  };

  // Helper to discover who is BYE this active tab round
  const getRoundByePlayer = (roundNum: number): string | null => {
    const hasOddPlayers = participants.length % 2 !== 0;
    if (!hasOddPlayers) return null;

    // In circular algorithm, the rotation element paired with "BYE" is resting
    // Let's deduce BYE based on roster
    const list = [...participants];
    list.push("BYE");

    const rotation = [...list];
    for (let r = 1; r < roundNum; r++) {
      const lastElement = rotation[rotation.length - 1];
      for (let k = rotation.length - 1; k > 1; k--) {
        rotation[k] = rotation[k - 1];
      }
      rotation[1] = lastElement;
    }

    const numPlayers = list.length;
    for (let i = 0; i < numPlayers / 2; i++) {
      const p1 = rotation[i];
      const p2 = rotation[numPlayers - 1 - i];
      if (p1 === "BYE") return p2;
      if (p2 === "BYE") return p1;
    }
    return null;
  };

  const byePlayerThisRound = getRoundByePlayer(activeRoundTab);

  // Group matches by round for UI viewing tab
  const getMatchesByRound = () => {
    let filtered = matches;
    if (fixtureFilter === "PENDING") {
      filtered = matches.filter(m => !m.isCompleted);
    } else if (fixtureFilter === "COMPLETED") {
      filtered = matches.filter(m => m.isCompleted);
    }
    return filtered.filter(m => m.round === activeRoundTab);
  };

  const roundMatches = getMatchesByRound();

  // Prevent UI flashing or hydration mismatch
  if (!mounted) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-300">
        <div className="relative w-20 h-20 mb-6">
          <div className="absolute inset-0 rounded-full border-4 border-slate-800 animate-pulse"></div>
          <div className="absolute inset-x-0 top-0 h-4 bg-emerald-500 rounded-full animate-bounce"></div>
        </div>
        <p className="font-medium text-lg tracking-wider font-display text-emerald-400 font-mono">LOADING TOURNAMENT HUB...</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8">
      
      {/* Visual Header */}
      <header className="flex flex-col md:flex-row justify-between items-center p-6 bg-indigo-900 border-b-4 border-emerald-500 text-white shadow-md gap-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-emerald-500 flex items-center justify-center rounded-none rotate-45 select-none shrink-0 border border-emerald-400">
            <div className="-rotate-45 font-black text-xl text-indigo-950">T</div>
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tighter uppercase italic text-white flex items-baseline gap-1">
              PONGMASTER <span className="text-emerald-400 font-light text-xs md:text-sm tracking-widest uppercase italic block not-italic">Pro-League</span>
            </h1>
            <p className="text-[10px] uppercase tracking-widest text-indigo-200 font-mono font-bold">
              Match & Tournament Director
            </p>
          </div>
        </div>

        {/* Current status indicator bar */}
        <div className="flex flex-wrap items-center justify-center md:justify-end gap-3 w-full md:w-auto">
          <div className="text-[10px] font-mono bg-indigo-950 px-3 py-1.5 rounded-none text-slate-300 border border-indigo-800/60 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
            UTC 2026-06-13
          </div>

          <span className={`px-4 py-1.5 rounded-none text-[10px] font-extrabold uppercase tracking-widest border ${
            tournamentStatus === "SETUP" 
              ? "bg-amber-500 text-slate-950 border-amber-600"
              : tournamentStatus === "LEAGUE"
              ? "bg-sky-500 text-slate-950 border-sky-600"
              : tournamentStatus === "FINAL"
              ? "bg-rose-500 text-slate-950 border-rose-600"
              : "bg-emerald-500 text-slate-950 border-emerald-600"
          }`}>
            Status: {tournamentStatus}
          </span>

          {tournamentStatus !== "SETUP" && (
            <button
              onClick={() => handleResetTournament(true)}
              className="px-4 py-1.5 text-[10px] font-extrabold text-slate-200 hover:text-white border border-white/20 hover:bg-white/10 rounded-none bg-indigo-950 transition-all flex items-center gap-1.5 uppercase tracking-widest"
              title="Full Reset"
            >
              <RefreshCw className="w-3 h-3" />
              Reset Hub
            </button>
          )}
        </div>
      </header>

      {/* STAGE 1: SETUP SCREEN */}
      {tournamentStatus === "SETUP" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Controls: Participant Input */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-none p-6 space-y-6 shadow-sm border-t-4 border-l-4 border-indigo-900">
            <div className="space-y-1">
              <h2 className="text-lg font-black uppercase tracking-tight text-indigo-900 border-b-2 border-emerald-500 pb-1 flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-900" />
                Add Participants
              </h2>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-bold">
                Register player names or team titles. Establish a round-robin roster of at least 3 names.
              </p>
            </div>

            <form onSubmit={handleAddParticipant} className="flex gap-2">
              <input
                type="text"
                placeholder="Type name (e.g. Fan Zhendong, Ma Long, Felix Lebrun...)"
                value={newParticipant}
                onChange={(e) => setNewParticipant(e.target.value)}
                maxLength={25}
                className="flex-1 bg-slate-50 border-2 border-slate-200 text-slate-900 font-semibold px-4 py-3 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600 focus:bg-white rounded-none text-sm transition-colors"
              />
              <button
                type="submit"
                className="bg-emerald-500 hover:bg-emerald-600 text-indigo-950 font-black uppercase tracking-widest px-5 py-3 rounded-none transition-colors border-b-2 border-emerald-700 flex items-center gap-2 text-xs shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </form>

            {/* Quick-Seed Buttons to simplify developer review */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-none space-y-2">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                Quick-Starter Seeding Templates:
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickSeed(3)}
                  className="bg-white border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 px-3 py-1.5 text-xs font-bold text-indigo-900 uppercase tracking-wide rounded-none transition-colors"
                >
                  ⚡ Seed 3 Players
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSeed(4)}
                  className="bg-white border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 px-3 py-1.5 text-xs font-bold text-indigo-900 uppercase tracking-wide rounded-none transition-colors"
                >
                  ⚡ Seed 4 Players
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSeed(5)}
                  className="bg-white border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 px-3 py-1.5 text-xs font-bold text-indigo-900 uppercase tracking-wide rounded-none transition-colors"
                >
                  ⚡ Seed 5 (Odd/Byes)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSeed(6)}
                  className="bg-white border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 px-3 py-1.5 text-xs font-bold text-indigo-900 uppercase tracking-wide rounded-none transition-colors"
                >
                  ⚡ Seed 8 Players
                </button>
              </div>
            </div>

            {/* Render Registered Roster */}
            <div className="space-y-3">
              <div className="flex justify-between items-center bg-slate-100 p-2.5 rounded-none border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  Active Participants: <strong className="text-indigo-900 font-extrabold text-xs">{participants.length}</strong>
                </span>
                {participants.length > 0 && (
                  <button
                    onClick={() => {
                      if(confirm("Empty roster?")) setParticipants([]);
                    }}
                    className="text-[10px] font-black text-rose-600 hover:text-rose-800 uppercase tracking-wider transition-colors"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {participants.length === 0 ? (
                <div className="text-center p-8 bg-slate-50 border border-slate-200 rounded-none text-slate-400 space-y-1">
                  <User className="w-8 h-8 mx-auto opacity-30 text-indigo-900" />
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Roster is empty</p>
                  <p className="text-[11px] text-slate-400">Register player names manually or select templates above.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                  <AnimatePresence initial={false}>
                    {participants.map((player, idx) => (
                      <motion.div
                        key={player + idx}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200 border-l-4 border-indigo-600 shadow-sm rounded-none"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono font-bold text-indigo-500 bg-white border border-slate-200 w-5 h-5 flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-bold truncate text-slate-900">
                            {player}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveParticipant(idx)}
                          className="p-1 hover:text-rose-600 text-slate-400 transition-colors"
                          title="Remove player"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Launch Tournament Generator Control */}
            <div className="pt-4 border-t border-slate-200">
              {participants.length < 3 ? (
                <div className="p-3 bg-amber-50 border border-amber-200 flex items-start gap-2.5 rounded-none">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-amber-800 font-bold leading-normal uppercase">
                    Roster requirements: You need <strong>at least 3 participants</strong> to build a round-robin schedule. Please register {3 - participants.length} more.
                  </p>
                </div>
              ) : (
                <button
                  onClick={handleGenerateSchedule}
                  className="w-full py-4 bg-indigo-900 text-white font-bold text-xs uppercase tracking-[0.2em] shadow-lg hover:bg-black transition-colors rounded-none border-b-4 border-indigo-950 flex items-center justify-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  Generate Round-Robin Schedule
                </button>
              )}
            </div>
          </section>

          {/* Side Info: Rules & Criteria */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-none p-6 space-y-6 shadow-sm border-t-4 border-l-4 border-emerald-500">
            <div className="space-y-4">
              <h2 className="text-md font-black uppercase tracking-tight text-indigo-950 border-b-2 border-emerald-500 pb-1 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-emerald-500" />
                Tournament Structure
              </h2>
              
              <div className="space-y-4 text-xs leading-relaxed text-slate-600">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-none space-y-1">
                  <span className="font-bold text-indigo-950 uppercase tracking-wider block">🏆 Fully Automatic Round-Robin</span>
                  <p className="text-[11px]">Every participant plays every other player. If roster total is odd, we automatically factor in balanced BYE rounds so that matches are optimized perfectly.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-none space-y-1">
                  <span className="font-bold text-indigo-950 uppercase tracking-wider block">📊 Standard Points Scoring</span>
                  <p className="text-[11px]">Earn <strong className="text-emerald-600 font-black">2 points for a WIN</strong>. Loss awards 0 points. Draws are strictly forbidden; ties must enter score break-offs.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-none space-y-1">
                  <span className="font-bold text-indigo-950 uppercase tracking-wider block">⚡ Metric Precision Rating (PR)</span>
                  <p className="font-mono text-[11px] bg-slate-100 p-1 block my-1">PR = Total Points Scored / Total Points Conceded</p>
                  <p className="text-[11px]">In tie situations, PR breaks ties fairly down to the smallest score fractions.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-none space-y-2">
                  <span className="font-bold text-indigo-950 uppercase tracking-wider block">🏆 Official Ranking Tier Order</span>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-700 text-[11px]">
                    <li>Most Total Match Points</li>
                    <li>Superior Performance Rate (PR)</li>
                    <li>Highest Total Scored Points</li>
                    <li>Head-to-head direct match outcome</li>
                    <li>Alphabetical name tiebreaker</li>
                  </ol>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-none space-y-1">
                  <span className="font-bold text-indigo-950 uppercase tracking-wider block">⚔️ The Grand Finale</span>
                  <p className="text-[11px]">Once all scheduled round-robin matchups conclude, the top 2 ranked participants are automatically drawn to battle in a decisive championship match.</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* STAGE 2, 3, 4: ACTIVE TOURNAMENT VIEWPORTS */}
      {tournamentStatus !== "SETUP" && (
        <div className="space-y-8">
          
          {/* Champion Coronated Banner Spotlight */}
          {tournamentStatus === "CHAMPION" && champion && (
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="relative p-8 rounded-none bg-indigo-900 border-b-4 border-emerald-500 shadow-xl overflow-hidden text-center space-y-4"
            >
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-40 bg-emerald-500/10 blur-3xl rounded-none"></div>
              
              <div className="relative inline-flex flex-col items-center">
                <div className="absolute -top-3 -right-3">
                  <Sparkles className="w-6 h-6 text-emerald-400" />
                </div>
                <div className="p-5 rounded-none bg-emerald-500 text-indigo-950 shadow-xl border border-emerald-400">
                  <Trophy className="w-10 h-10" />
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[10px] uppercase font-mono tracking-[0.4em] text-emerald-400 font-bold block">
                  The Glorious Winner
                </span>
                <h2 className="text-3xl md:text-5xl font-black text-white tracking-tighter uppercase italic">
                  {champion}
                </h2>
                <p className="text-indigo-200 max-w-lg mx-auto text-xs uppercase tracking-wider font-semibold leading-normal">
                  The final duel has completed! {champion} has emerged victoriously to claim the top step of the absolute podium!
                </p>
              </div>

              {/* Stats Capsule during tournament */}
              <div className="flex justify-center flex-wrap gap-4 pt-2">
                <div className="px-4 py-2 bg-indigo-950 border border-indigo-800 rounded-none">
                  <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">Champion Record</p>
                  <p className="text-lg font-black text-emerald-400 uppercase italic">
                    {standings.find(s => s.name === champion)?.wins ?? 0} WINS
                  </p>
                </div>
                {finalMatch && finalMatch.isCompleted && (
                  <div className="px-4 py-2 bg-indigo-950 border border-indigo-800 rounded-none">
                    <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">Finals Score</p>
                    <p className="text-lg font-black text-white font-mono">
                      {finalMatch.player1 === champion ? `${finalMatch.player1Score} - ${finalMatch.player2Score}` : `${finalMatch.player2Score} - ${finalMatch.player1Score}`}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={() => handleResetTournament(true)}
                  className="px-6 py-3 rounded-none font-black bg-emerald-500 text-indigo-950 text-xs uppercase tracking-widest hover:bg-emerald-600 transition-colors shadow-lg border-b-4 border-emerald-700"
                >
                  Start Fresh Tournament
                </button>
                <button
                  onClick={() => handleResetTournament(false)}
                  className="px-6 py-3 rounded-none font-black bg-indigo-950 hover:bg-indigo-950/60 text-slate-200 text-xs border border-white/20 transition-colors uppercase tracking-widest"
                >
                  Redistribute Roster
                </button>
              </div>
            </motion.div>
          )}

          {/* FINAL SPOTLIGHT CARD (Visible during "FINAL" / "CHAMPION" phase) */}
          {(tournamentStatus === "FINAL" || tournamentStatus === "CHAMPION") && finalMatch && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 md:p-8 rounded-none border-b-4 border-emerald-500 bg-indigo-900 text-white relative shadow-xl overflow-hidden"
            >
              {/* Corner badge */}
              <div className="absolute top-4 right-4 text-[10px] font-black uppercase tracking-widest py-1 px-2.5 bg-emerald-505 text-emerald-400 border border-emerald-500/30 rounded-none">
                🏆 CHAMPIONSHIP MATCH
              </div>

              <div className="max-w-xl mx-auto space-y-6">
                <div className="text-center space-y-1">
                  <h3 className="text-lg font-black uppercase tracking-tighter text-white">
                    The Grand Championship Final
                  </h3>
                  <p className="text-xs text-indigo-200 uppercase tracking-wider font-bold">
                    The absolute top two contenders face off. Tie score is not allowed. Choose the champion!
                  </p>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-center gap-8 bg-indigo-950/40 p-6 rounded-none border border-indigo-805/70">
                  
                  {/* Player 1 Details */}
                  <div className="text-center md:text-right space-y-1 md:flex-1">
                    <div className="flex justify-center md:justify-end items-center gap-2">
                      <Award className={`w-4 h-4 ${champion === finalMatch.player1 ? "text-emerald-400 animate-bounce" : "text-white/40"}`} />
                      <span className="text-base font-black uppercase tracking-wide truncate" title={finalMatch.player1}>
                        {finalMatch.player1}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono tracking-widest font-bold text-emerald-400 uppercase">
                      RANK #1 SEED
                    </span>
                  </div>

                  {/* SCORE INPUT 1 VS SCORE INPUT 2 */}
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={0}
                      disabled={tournamentStatus === "CHAMPION"}
                      value={finalMatch.player1Score !== null ? finalMatch.player1Score : ""}
                      onChange={(e) => handleFinalScoreChange(1, e.target.value)}
                      placeholder="-"
                      className="w-16 h-12 bg-indigo-850 border-2 border-emerald-500 text-center font-black text-xl text-white focus:outline-none focus:border-white rounded-none disabled:opacity-75"
                    />
                    <span className="text-emerald-500 font-extrabold italic text-sm">VS</span>
                    <input
                      type="number"
                      min={0}
                      disabled={tournamentStatus === "CHAMPION"}
                      value={finalMatch.player2Score !== null ? finalMatch.player2Score : ""}
                      onChange={(e) => handleFinalScoreChange(2, e.target.value)}
                      placeholder="-"
                      className="w-16 h-12 bg-indigo-850 border-2 border-emerald-500 text-center font-black text-xl text-white focus:outline-none focus:border-white rounded-none disabled:opacity-75"
                    />
                  </div>

                  {/* Player 2 Details */}
                  <div className="text-center md:text-left space-y-1 md:flex-1">
                    <div className="flex justify-center md:justify-start items-center gap-2">
                      <span className="text-base font-black uppercase tracking-wide truncate" title={finalMatch.player2}>
                        {finalMatch.player2}
                      </span>
                      <Award className={`w-4 h-4 ${champion === finalMatch.player2 ? "text-emerald-400 animate-bounce" : "text-white/40"}`} />
                    </div>
                    <span className="text-[10px] font-mono tracking-widest font-bold text-emerald-400 uppercase">
                      RANK #2 SEED
                    </span>
                  </div>

                </div>

                {/* Inline error for final match */}
                {finalMatchError && (
                  <div className="p-3 bg-red-500/20 border border-red-500/40 text-red-200 text-xs font-bold text-center rounded-none flex items-center justify-center gap-2 uppercase tracking-wide">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                    <span>{finalMatchError}</span>
                  </div>
                )}

                {/* Coronation Button */}
                {tournamentStatus === "FINAL" && (
                  <button
                    onClick={handleSaveFinalMatch}
                    className="mt-6 w-full h-14 bg-emerald-500 hover:bg-emerald-600 text-indigo-950 font-black uppercase tracking-widest text-sm shadow-xl border-b-4 border-emerald-700 transition-colors rounded-none flex items-center justify-center gap-2"
                  >
                    <Trophy className="w-5 h-5 text-indigo-950" />
                    Crown Champion
                  </button>
                )}

              </div>
            </motion.div>
          )}

          {/* ACTIVE TOURNAMENT STATE DASHBOARD GRID */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* LEFT COLUMN: STANDINGS AND POINTS TABLE (65%) */}
            <section id="standings-table" className="lg:col-span-8 bg-white border border-slate-200 rounded-none p-6 shadow-sm border-t-4 border-l-4 border-indigo-900 space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="space-y-1">
                  <h2 className="text-lg font-black uppercase tracking-tight text-indigo-900 border-b-2 border-emerald-500 pb-1 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-indigo-900" />
                    Standings & Leaderboard
                  </h2>
                  <p className="text-xs text-slate-500 uppercase tracking-wider font-bold">
                    Real-time rankings updated automatically from match entries.
                  </p>
                </div>
                
                {/* Score Key */}
                <div className="flex items-center gap-2 text-[10px] font-mono bg-slate-50 py-1.5 px-3 rounded-none text-slate-500 border border-slate-200 uppercase tracking-wider">
                  <span className="text-emerald-600 font-extrabold">PTS: Points</span>
                  <span>•</span>
                  <span className="text-indigo-900 font-extrabold">PR: Perf. Rate</span>
                </div>
              </div>

              {/* Roster Ranking Table */}
              <div className="overflow-x-auto -mx-6 sm:mx-0">
                <table className="w-full text-left border-collapse min-w-[550px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-mono text-[10px] uppercase tracking-wider">
                      <th className="py-2 px-4 text-center w-12">Rank</th>
                      <th className="py-2 px-4">Participant Name</th>
                      <th className="py-2 px-3 text-center">Played</th>
                      <th className="py-2 px-3 text-center text-emerald-400">Wins</th>
                      <th className="py-2 px-3 text-center">Losses</th>
                      <th className="py-2 px-3 text-center text-white">Scored</th>
                      <th className="py-2 px-3 text-center">Conceded</th>
                      <th className="py-2 px-4 text-center text-emerald-400">PR</th>
                      <th className="py-2 px-4 text-right pr-6 font-bold text-slate-300">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {standings.map((stat, idx) => {
                      const isTopTwo = idx < 2;
                      const isChampion = tournamentStatus === "CHAMPION" && champion === stat.name;
                      
                      return (
                        <tr
                          key={stat.name}
                          className={`transition-colors group ${
                            isChampion 
                              ? "bg-emerald-50 font-bold border-l-4 border-emerald-500" 
                              : isTopTwo && tournamentStatus === "LEAGUE"
                              ? "bg-indigo-50 font-bold border-l-4 border-indigo-900"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          {/* RANK BADGE */}
                          <td className="py-3 px-4 text-center font-bold">
                            <div className="flex justify-center items-center">
                              {idx === 0 ? (
                                <span className="flex items-center justify-center px-1.5 py-0.5 bg-emerald-500 text-indigo-950 text-[10px] font-black tracking-tighter rounded-none border border-emerald-400">
                                  1st
                                </span>
                              ) : idx === 1 ? (
                                <span className="flex items-center justify-center px-1.5 py-0.5 bg-indigo-900 text-white text-[10px] font-black tracking-tighter rounded-none">
                                  2nd
                                </span>
                              ) : idx === 2 ? (
                                <span className="flex items-center justify-center px-1.5 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-300 rounded-none">
                                  3rd
                                </span>
                              ) : (
                                <span className="font-mono text-xs text-slate-400">{idx + 1}</span>
                              )}
                            </div>
                          </td>

                          {/* USER NAME & TAGS */}
                          <td className="py-3 px-4 font-bold min-w-[140px] text-slate-900 text-sm">
                            <div className="flex items-center gap-2">
                              <span className={`truncate text-sm ${
                                isChampion ? "text-emerald-700 font-black" : "text-slate-900"
                              }`} title={stat.name}>
                                {stat.name}
                              </span>

                              {isChampion && (
                                <span className="flex items-center gap-1 px-2 py-0.5 text-[9px] font-extrabold uppercase bg-emerald-500 text-indigo-950 rounded-none font-mono">
                                  🏆 Champion
                                </span>
                              )}

                              {!isChampion && isTopTwo && (
                                <span className="px-2 py-0.5 text-[9px] font-bold uppercase bg-indigo-100 text-indigo-800 rounded-none font-mono border border-indigo-200">
                                  Finalists
                                </span>
                              )}
                            </div>
                          </td>

                          {/* P, W, L CLUSTERS */}
                          <td className="py-3 px-3 text-center text-xs font-mono text-slate-600 font-semibold">
                            {stat.played}
                          </td>
                          <td className="py-3 px-3 text-center text-xs font-mono font-bold text-emerald-600">
                            {stat.wins}
                          </td>
                          <td className="py-3 px-3 text-center text-xs font-mono text-slate-500">
                            {stat.losses}
                          </td>

                          {/* POINTS SCORED / CONCEDED */}
                          <td className="py-3 px-3 text-center text-xs font-mono text-indigo-950 font-semibold">
                            {stat.scored}
                          </td>
                          <td className="py-3 px-3 text-center text-xs font-mono text-slate-400">
                            {stat.conceded}
                          </td>

                          {/* PERFORMANCE RATE */}
                          <td className="py-3 px-4 text-center">
                            <span className="text-xs font-mono text-indigo-900 font-bold" title="Points Scored / Points Conceded Ratio">
                              {stat.performanceRate === Number.MAX_VALUE || stat.performanceRate > 100
                                ? "∞"
                                : stat.performanceRate.toFixed(3)}
                            </span>
                          </td>

                          {/* TOTAL POINTS */}
                          <td className="py-3 px-4 text-right pr-6">
                            <span className="text-sm font-black text-indigo-900">
                              {stat.points}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer / Info */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-none space-y-1">
                <h4 className="text-[10px] uppercase font-mono font-black text-indigo-900 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-indigo-900" />
                  Ranks Criterion Order Summary:
                </h4>
                <p className="text-[11px] text-slate-500 font-semibold leading-normal">
                  Standings sort automatically by: Highest Match Points (PTS: 2 for Win, 0 for Loss) &rarr; Higher Performance Rate (PR) &rarr; Total Points Scored &rarr; Head-to-Head winner of direct match &rarr; A-Z name tiebreaker.
                </p>
              </div>
            </section>

            {/* RIGHT COLUMN: FIXTURES AND RESULTS ENTRY (35%) */}
            <section id="match-fixtures" className="lg:col-span-4 bg-white border border-slate-200 rounded-none p-6 shadow-sm border-t-4 border-l-4 border-indigo-900 space-y-6">
              <div className="space-y-1">
                <h2 className="text-lg font-black uppercase tracking-tight text-indigo-900 border-b-2 border-emerald-500 pb-1 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-indigo-900" />
                  Tournament Fixtures
                </h2>
                <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">
                  Select a round to view scheduled pairings and record results.
                </span>
              </div>

              {/* Round Selection Slideable Tabs */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono pb-1 border-b border-slate-200">
                  <span className="uppercase tracking-wider font-extrabold text-[10px]">Rounds List</span>
                  <span className="uppercase tracking-wider font-extrabold text-[10px]">
                    Round <strong className="text-indigo-900">{activeRoundTab}</strong> of {totalRounds}
                  </span>
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-2">
                  {Array.from({ length: totalRounds }).map((_, rIdx) => {
                    const roundNum = rIdx + 1;
                    const rMatches = matches.filter(m => m.round === roundNum);
                    const completedForRound = rMatches.every(m => m.isCompleted);
                    
                    return (
                      <button
                        key={roundNum}
                        onClick={() => setActiveRoundTab(roundNum)}
                        className={`flex-shrink-0 px-3.5 py-1.5 rounded-none font-mono text-xs font-bold transition-all ${
                          activeRoundTab === roundNum
                            ? "bg-emerald-500 text-indigo-950 border border-emerald-400 shadow-sm font-black"
                            : completedForRound
                            ? "bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-600 font-bold"
                            : "bg-white border border-slate-200 hover:bg-slate-50 text-slate-400 hover:text-slate-600"
                        }`}
                      >
                        R{roundNum}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filter controls */}
              <div className="flex gap-2">
                {(["ALL", "PENDING", "COMPLETED"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setFixtureFilter(f)}
                    className={`flex-1 py-1.5 rounded-none font-mono text-[10px] font-black tracking-widest uppercase transition-all ${
                      fixtureFilter === f
                        ? "bg-indigo-900 text-white border border-indigo-950"
                        : "bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-700 border border-slate-200"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              {/* Resting / Bye Alert */}
              {byePlayerThisRound && (
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-none flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-indigo-900" />
                    <span className="text-xs text-indigo-900 font-bold uppercase tracking-wider">
                      Resting (BYE):
                    </span>
                  </div>
                  <strong className="text-xs text-indigo-950 font-black uppercase tracking-wider truncate max-w-[120px]" title={byePlayerThisRound}>
                    {byePlayerThisRound}
                  </strong>
                </div>
              )}

              {/* Matches List */}
              <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                {roundMatches.length === 0 ? (
                  <div className="text-center p-8 bg-slate-50 rounded-none border border-slate-200 text-slate-400 text-xs font-bold uppercase tracking-wider">
                    No matchups correspond to this filter for Round {activeRoundTab}.
                  </div>
                ) : (
                  roundMatches.map((m) => {
                    const errorMsg = matchErrors[m.id];
                    
                    return (
                      <div
                        key={m.id}
                        className={`p-4 rounded-none border transition-all ${
                          m.isCompleted
                            ? "bg-slate-50 border-slate-200 opacity-90"
                            : "bg-white border-slate-350 shadow-sm"
                        }`}
                      >
                        {/* Match Status Strip */}
                        <div className="flex justify-between items-center text-[10px] uppercase font-mono tracking-widest font-black mb-3">
                          <span className="text-slate-400">Match #{m.id.split("-")[1]}</span>
                          {m.isCompleted ? (
                            <span className="text-emerald-700 font-bold text-[9px] uppercase tracking-wider bg-emerald-50 px-2 py-0.5 border border-emerald-250">
                              Completed
                            </span>
                          ) : (
                            <span className="text-amber-700 font-bold text-[9px] uppercase tracking-wider bg-amber-50 px-2 py-0.5 border border-amber-250">
                              Pending Record
                            </span>
                          )}
                        </div>

                        {/* Player score inputs grid */}
                        <div className="space-y-3">
                          
                          {/* Player 1 Row */}
                          <div className="flex justify-between items-center bg-white p-2.5 rounded-none border border-slate-200">
                            <span className={`text-xs font-bold truncate max-w-[140px] uppercase ${
                              m.isCompleted && m.player1Score !== null && m.player2Score !== null && m.player1Score > m.player2Score
                                ? "text-emerald-700 font-black"
                                : "text-slate-800"
                            }`} title={m.player1}>
                              {m.player1}
                            </span>
                            <input
                              type="number"
                              min={0}
                              placeholder="Score"
                              value={m.player1Score !== null ? m.player1Score : ""}
                              onChange={(e) => handleScoreChange(m.id, 1, e.target.value)}
                              className="w-16 px-2.5 py-1 text-center bg-white border-2 border-slate-200 text-slate-900 font-mono text-sm font-black focus:outline-none focus:border-indigo-600 rounded-none"
                            />
                          </div>

                          {/* Player 2 Row */}
                          <div className="flex justify-between items-center bg-white p-2.5 rounded-none border border-slate-200">
                            <span className={`text-xs font-bold truncate max-w-[140px] uppercase ${
                              m.isCompleted && m.player1Score !== null && m.player2Score !== null && m.player2Score > m.player1Score
                                ? "text-emerald-700 font-black"
                                : "text-slate-800"
                            }`} title={m.player2}>
                              {m.player2}
                            </span>
                            <input
                              type="number"
                              min={0}
                              placeholder="Score"
                              value={m.player2Score !== null ? m.player2Score : ""}
                              onChange={(e) => handleScoreChange(m.id, 2, e.target.value)}
                              className="w-16 px-2.5 py-1 text-center bg-white border-2 border-slate-200 text-slate-900 font-mono text-sm font-black focus:outline-none focus:border-indigo-600 rounded-none"
                            />
                          </div>

                        </div>

                        {/* Render inline validation errors */}
                        {errorMsg && (
                          <div className="mt-3 p-2 bg-red-50 border border-red-200 text-[11px] font-bold text-red-600 rounded-none flex items-center gap-1.5 uppercase tracking-wide">
                            <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                            <span>{errorMsg}</span>
                          </div>
                        )}

                        {/* Save Trigger Button */}
                        <div className="mt-3">
                          <button
                            onClick={() => handleSaveMatchResult(m.id)}
                            className={`w-full py-2 px-3 rounded-none text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                              m.isCompleted
                                ? "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 uppercase tracking-wider"
                                : "bg-emerald-500 hover:bg-emerald-600 text-indigo-950 font-black border-b-2 border-emerald-700 uppercase tracking-widest"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            {m.isCompleted ? "Update Score" : "Save Result"}
                          </button>
                        </div>

                      </div>
                    );
                  })
                )}
              </div>

              {/* Tournament reset / settings box */}
              <div className="pt-4 border-t border-slate-200 flex gap-2">
                <button
                  onClick={() => handleResetTournament(false)}
                  className="flex-1 py-2 px-3 text-xs font-black bg-white text-indigo-900 hover:bg-slate-50 border border-slate-200 rounded-none transition-colors uppercase tracking-widest"
                >
                  Change Roster
                </button>
                <button
                  onClick={() => handleResetTournament(true)}
                  className="flex-1 py-2 px-3 text-xs font-black bg-red-500 text-white hover:bg-red-600 border-b-2 border-red-700 rounded-none transition-all uppercase tracking-widest"
                >
                  Reset All
                </button>
              </div>

            </section>

          </div>
        </div>
      )}

      {/* Visual Footer Credit */}
      <footer className="text-center pt-8 border-t border-slate-200 text-[10px] font-mono font-black text-slate-400 mt-12 tracking-widest uppercase">
        APEX ARENA SYSTEM • AUTOMATED ROUND-ROBIN LEAGUE CORE • LOCAL STORAGE SECURED
      </footer>

    </div>
  );
}
