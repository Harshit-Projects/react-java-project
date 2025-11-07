import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { 
    getFirestore, doc, getDoc, setDoc, collection, onSnapshot, addDoc, deleteDoc, 
    query, where, writeBatch, Timestamp, getDocs, updateDoc, orderBy, 
    arrayUnion, increment 
} from 'firebase/firestore';
import { 
    Plus, Trash2, CheckCircle, XCircle, Award, Trophy, Sparkles, Star, 
    ShieldCheck, Crown, X, Shuffle, History, Settings, SkipForward, Swords, Edit
} from 'lucide-react';

// --- Firebase Configuration ---
// This logic is required for the preview environment
const firebaseConfig = typeof __firebase_config !== 'undefined' 
    ? JSON.parse(__firebase_config) 
    : {
        apiKey: "YOUR_API_KEY",
        authDomain: "YOUR_AUTH_DOMAIN",
        projectId: "YOUR_PROJECT_ID",
        storageBucket: "YOUR_STORAGE_BUCKET",
        messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
        appId: "YOUR_APP_ID"
    };

// This logic is required for the preview environment
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- Constants ---
const ACHIEVEMENTS = {
    tasks: [
        { count: 10, name: 'Bronze Task Medal', icon: Award, color: '#CD7F32' },
        { count: 25, name: 'Silver Task Medal', icon: Award, color: '#C0C0C0' },
        { count: 50, name: 'Gold Task Medal', icon: Award, color: '#FFD700' },
        { count: 100, name: 'Platinum Task Trophy', icon: Trophy, color: '#E5E4E2' },
        { count: 200, name: 'Diamond Task Trophy', icon: Trophy, color: '#b9f2ff' },
        { count: 300, name: 'Master Task Trophy', icon: Trophy, color: '#ffb3ff' },
        { count: 500, name: 'Grandmaster Task Trophy', icon: Trophy, color: '#ff8a8a' },
    ],
    streaks: [
        { count: 3, name: '3-Day Streak', icon: Star, color: '#FFD700' },
        { count: 7, name: '7-Day Streak', icon: ShieldCheck, color: '#4CAF50' },
        { count: 30, name: '30-Day Streak', icon: ShieldCheck, color: '#2196F3' },
    ]
};
const CHAMPION_TROPHY = { count: 100, name: 'Champion Trophy', description: 'Awarded for completing 100 tasks. A true sign of dedication!', icon: Crown, color: 'gold' };
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// --- Helper Functions ---
const calculateLevelInfo = (stats) => {
    const points = stats.points || 0;
    const level = stats.level || 1;
    const xpAtLevelStart = stats.xpAtLevelStart || 0;

    const xpToCompleteLevel = 50 + (level - 1) * 5;
    const xpInCurrentLevel = points - xpAtLevelStart;
    const progress = xpToCompleteLevel > 0 ? (xpInCurrentLevel / xpToCompleteLevel) * 100 : 0;
    
    return { level, xpInCurrentLevel, xpToCompleteLevel, progress };
};

const getBadgeInfo = (level) => {
    if (level >= 80) return { name: 'Legend', color: 'text-pink-500' };
    if (level >= 65) return { name: 'Grand Master', color: 'text-pink-400' };
    if (level >= 50) return { name: 'Master', color: 'text-purple-400' };
    if (level >= 35) return { name: 'Expert', color: 'text-purple-300' };
    if (level >= 20) return { name: 'Elite', color: 'text-blue-400' };
    if (level >= 5) return { name: 'Pro', color: 'text-blue-300' };
    return { name: 'Starter', color: 'text-gray-400' };
};

const checkForLevelUp = (points, currentStats) => {
    const { level, xpAtLevelStart } = currentStats;
    const xpNeededForCurrentLevel = 50 + (level - 1) * 5;
    const nextLevelThreshold = xpAtLevelStart + xpNeededForCurrentLevel;

    if (points >= nextLevelThreshold) {
        return {
            level: level + 1,
            xpAtLevelStart: nextLevelThreshold,
        };
    }
    return null;
};


// --- Child Components ---

// === CSS Styles ===
const portalStyles = `
body.portal-loading {
    overflow: hidden;
}
#portal-loader {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background-color: #1a202c;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: opacity 1s ease-out;
    opacity: 1;
}
#portal-loader.fading-out {
    opacity: 0;
}
.portal-circle {
    width: 0px;
    height: 0px;
    border-radius: 50%;
    opacity: 0;
    transform: scale(0);
    position: relative;
    animation: expandPortal 3s ease-in-out forwards;
    display: flex;
    align-items: center;
    justify-content: center;
}
.portal-circle::before {
    content: '';
    position: absolute;
    inset: -20px;
    border-radius: inherit;
    background: linear-gradient(to right, #8b5cf6, #ec4899);
    filter: blur(40px);
    opacity: 0.6;
    z-index: -1;
}
.portal-circle.glassy {
    background: rgba(255, 255, 255, 0.05);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border: 1px solid rgba(255, 255, 255, 0.1);
}
.portal-content {
    opacity: 0;
    transform: translateY(20px);
    transition: opacity 0.8s ease-out, transform 0.8s ease-out;
    transition-delay: 2s;
}
.portal-content.show {
    opacity: 1;
    transform: translateY(0);
}
@keyframes expandPortal {
    0% {
        width: 0px;
        height: 0px;
        opacity: 0;
        transform: scale(0);
    }
    30% {
        width: 100px;
        height: 100px;
        opacity: 0.8;
        transform: scale(0.8);
    }
    100% {
        width: 200vw;
        height: 200vh;
        opacity: 1;
        transform: scale(1);
    }
}
`;

/**
 * REPLACED: This is the new PortalLoader component
 */
const PortalLoader = ({ onComplete }) => {
    const [showContent, setShowContent] = useState(false);
    const [fadeOut, setFadeOut] = useState(false);

    useEffect(() => {
        document.body.classList.add('portal-loading');

        const contentTimer = setTimeout(() => {
            setShowContent(true);
        }, 1000); 

        const fadeOutTimer = setTimeout(() => {
            setFadeOut(true);
        }, 4000); 

        const completeTimer = setTimeout(() => {
            if (onComplete) {
                onComplete();
            }
            document.body.classList.remove('portal-loading');
        }, 5000); 

        return () => {
            clearTimeout(contentTimer);
            clearTimeout(fadeOutTimer);
            clearTimeout(completeTimer);
            document.body.classList.remove('portal-loading');
        };
    }, [onComplete]);

    return (
        <>
            <style>{portalStyles}</style>
            <div id="portal-loader" className={fadeOut ? 'fading-out' : ''}>
                <div className="portal-circle glassy">
                    <div className={`portal-content ${showContent ? 'show' : ''} flex flex-col items-center`}>
                        <svg className="w-20 h-20 mb-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>
                        <h1 className="text-3xl font-extrabold tracking-widest mt-2 text-gray-100">TASK QUEST</h1>
                        <p className="text-lg text-gray-400 mt-2">Entering the experience...</p>
                    </div>
                </div>
            </div>
        </>
    );
};


const Header = ({ stats, onTrophyDrawerOpen, onSettingsOpen, levelInfo, onNextDay, currentDate, badgeInfo }) => (
    <header className="bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-2xl shadow-lg mb-8">
        <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-4">
                <div className="w-20 h-20 bg-black/20 rounded-full flex flex-col items-center justify-center border-2 border-purple-500 text-white flex-shrink-0">
                    <span className="text-sm font-medium -mb-1">LVL</span>
                    <span className="text-4xl font-extrabold tracking-tighter">{levelInfo.level}</span>
                </div>
                <div>
                    <h1 className="text-4xl font-extrabold text-white tracking-tight">Task Quest</h1>
                    <p className="text-gray-300">{currentDate}</p>
                </div>
            </div>
            
            <div className="hidden sm:block text-center">
                 <p className={`font-extrabold text-3xl tracking-wider ${badgeInfo.color}`}>{badgeInfo.name}</p>
            </div>

            <div className="flex items-center space-x-2 flex-shrink-0">
                <button onClick={onNextDay} className="p-2 bg-blue-500/80 hover:bg-blue-500 rounded-full text-white transition-colors shadow-md" title="Simulate Next Day"><SkipForward size={18} /></button>
                <button onClick={onSettingsOpen} className="p-2 bg-white/20 hover:bg-white/30 rounded-full transition-colors"><Settings size={18} /></button>
                <button onClick={onTrophyDrawerOpen} className="p-2 bg-white/20 hover:bg-white/30 rounded-full transition-colors"><Trophy size={18} className="text-yellow-400" /></button>
            </div>
        </div>
        <div className="sm:hidden text-center mb-4">
             <p className={`font-extrabold text-3xl tracking-wider ${badgeInfo.color}`}>{badgeInfo.name}</p>
        </div>
        <div className="mt-2">
            <div className="flex justify-between items-center mb-1 text-white">
                <span className="text-sm font-medium">{levelInfo.xpInCurrentLevel} / {levelInfo.xpToCompleteLevel} XP</span>
                <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center space-x-1 text-yellow-300">
                        <Sparkles size={16} />
                        <span className="font-bold">{stats.points || 0} Total XP</span>
                    </div>
                    <div className="flex items-center space-x-1 text-red-400">
                        <Star size={16} />
                        <span className="font-bold">{stats.streak || 0} Day Streak</span>
                    </div>
                </div>
            </div>
            <div className="w-full bg-black/20 rounded-full h-3 overflow-hidden border border-white/10">
                <div className="bg-gradient-to-r from-purple-500 to-pink-500 h-3 rounded-full transition-all duration-500" style={{width: `${levelInfo.progress}%`}}></div>
            </div>
        </div>
    </header>
);

const TaskItem = ({ task, onToggle, onDelete, onSkip, simulatedDate, processingId }) => {
    const getRemainingDaysText = (endDate) => {
        if (!endDate) return null;
        const jsEndDate = endDate.toDate();
        jsEndDate.setHours(23, 59, 59, 999);
        const today = new Date(simulatedDate);
        today.setHours(0, 0, 0, 0);
        
        const remaining = Math.ceil((jsEndDate - today) / (1000 * 60 * 60 * 24));
        
        if (remaining > 1) return `${remaining} DAYS LEFT`;
        if (remaining === 1) return `DUE TODAY`;
        return `OVERDUE`;
    };
    const remainingDaysText = task.isWeekly ? getRemainingDaysText(task.endDate) : null;

    return (
        <div className={`flex items-center p-3 rounded-xl transition-all duration-300 ${task.isComplete ? 'bg-green-500/20 text-gray-400' : 'bg-white/10 hover:bg-white/20'}`}>
            <button 
                onClick={() => onToggle(task.id, task.isComplete, task.isWeekly, task.isRepeating)} 
                className="mr-4 flex-shrink-0"
                disabled={processingId === task.id}
            >
                {task.isComplete ? <CheckCircle size={24} className="text-green-400" /> : <div className="w-6 h-6 rounded-full border-2 border-gray-500 hover:border-purple-400 transition-colors"></div>}
            </button>
            <span className={`flex-grow ${task.isComplete ? 'line-through' : ''}`}>{task.text}</span>
            <div className="flex items-center ml-auto pl-2">
                {task.isWeekly && <span className="text-xs font-bold bg-purple-500 text-white px-2 py-1 rounded-full">PRIORITY</span>}
                {task.isRepeating && <span className="text-xs font-bold bg-blue-500 text-white px-2 py-1 rounded-full">REPEATING</span>}
                {remainingDaysText && <span className={`ml-2 text-xs font-semibold px-2 py-1 rounded-full ${remainingDaysText === 'OVERDUE' || remainingDaysText === 'DUE TODAY' ? 'bg-red-500 text-white' : 'bg-black/20 text-gray-300'}`}>{remainingDaysText}</span>}
                {task.isRepeating && onSkip && !task.isComplete && (
                    <button onClick={() => onSkip(task.id)} className="ml-2 p-1 text-gray-500 hover:text-red-400 transition-colors" title="Skip for today">
                        <X size={16} />
                    </button>
                )}
                {task.isWeekly && onDelete && !task.isComplete && (
                    <button onClick={() => onDelete(task.id)} className="ml-2 p-1 text-gray-500 hover:text-red-400 transition-colors" title="Remove priority task">
                        <Trash2 size={16} />
                    </button>
                )}
            </div>
        </div>
    );
};

const AddTaskModal = ({ isOpen, onClose, onAddTask, onAddRepeatingTask, onAddPriorityToPool, onActivatePriorityTask, hasActivePriority, poolIsFull }) => {
    const [taskType, setTaskType] = useState('one-time');
    const [text, setText] = useState('');
    const [description, setDescription] = useState('');
    const [duration, setDuration] = useState(3);
    const [repeatDays, setRepeatDays] = useState([]);

    const handleDayToggle = (dayIndex) => setRepeatDays(prev => prev.includes(dayIndex) ? prev.filter(d => d !== dayIndex) : [...prev, dayIndex]);

    const resetAndClose = () => {
        setText(''); setDescription(''); setDuration(3); setRepeatDays([]);
        onClose();
    };

    const handleGeneralSubmit = (e) => {
        e.preventDefault();
        if (!text.trim()) return;

        if (taskType === 'one-time') {
            onAddTask(text);
        } else if (taskType === 'repeating') {
            if (repeatDays.length > 0) onAddRepeatingTask({ text, days: repeatDays });
            else { alert("Please select at least one day."); return; }
        }
        resetAndClose();
    };

    const handleAddToPool = () => {
        if (poolIsFull) return alert("Your priority quest pool is full (max 5). Complete or delete some before adding more.");
        if (!text.trim() || !description.trim()) return alert("Please provide a title and description.");
        onAddPriorityToPool({ title: text, description, duration: Number(duration) });
        resetAndClose();
    };

    const handleActivateQuest = () => {
        if (hasActivePriority) return alert("You already have an active priority quest. Complete it before adding a new one directly.");
        if (!text.trim() || !description.trim()) return alert("Please provide a title and description.");
        onActivatePriorityTask({ title: text, description, duration: Number(duration) });
        resetAndClose();
    };
    
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-gray-800/80 backdrop-blur-xl border border-white/20 w-full max-w-lg rounded-2xl shadow-2xl p-8 text-white">
                <div className="flex justify-between items-center mb-6"><h2 className="text-2xl font-extrabold">Add a New Quest</h2><button onClick={onClose} className="text-gray-400 hover:text-white"><X/></button></div>
                <form onSubmit={handleGeneralSubmit}>
                    <div className="mb-4">
                        <div className="flex bg-black/20 rounded-lg p-1"><button type="button" onClick={() => setTaskType('one-time')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition ${taskType === 'one-time' ? 'bg-purple-600 shadow-md' : 'hover:bg-white/10'}`}>One-Time</button><button type="button" onClick={() => setTaskType('repeating')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition ${taskType === 'repeating' ? 'bg-purple-600 shadow-md' : 'hover:bg-white/10'}`}>Repeating</button><button type="button" onClick={() => setTaskType('priority')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition ${taskType === 'priority' ? 'bg-purple-600 shadow-md' : 'hover:bg-white/10'}`}>Priority</button></div>
                    </div>
                    <input type="text" value={text} onChange={e => setText(e.target.value)} placeholder={taskType === 'priority' ? "Priority Quest Title..." : "Quest description..."} required className="w-full bg-white/10 border-2 border-white/20 rounded-lg p-3 mb-4 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors"/>
                    {taskType === 'priority' && <>
                        <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Description" required className="w-full bg-white/10 border-2 border-white/20 rounded-lg p-3 mb-4 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors" rows="2"></textarea>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Duration (in days)</label>
                        <input type="number" value={duration} onChange={e => setDuration(e.target.value)} min="1" max="30" required className="w-full bg-white/10 border-2 border-white/20 rounded-lg p-3 mb-4 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors"/>
                    </>}
                    {taskType === 'repeating' && <>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Repeat on:</label>
                        <div className="flex justify-center gap-1.5">{WEEKDAYS.map((day, index) => <button type="button" key={day} onClick={() => handleDayToggle(index)} className={`w-10 h-10 rounded-lg text-xs font-bold transition-all ${repeatDays.includes(index) ? 'bg-blue-500 text-white scale-110 shadow-lg' : 'bg-black/20 hover:bg-white/10'}`}>{day}</button>)}</div>
                    </>}
                    
                    {taskType !== 'priority' && <button type="submit" className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold py-3 rounded-lg mt-6 transition shadow-lg">Add to My Quests</button>}
                    {taskType === 'priority' && (
                        <div className="flex gap-4 mt-6">
                            <button type="button" onClick={handleAddToPool} disabled={poolIsFull} className="flex-1 bg-white/20 hover:bg-white/30 text-white font-bold py-3 rounded-lg transition disabled:bg-gray-700 disabled:cursor-not-allowed">Add to Shuffle Pool</button>
                            <button type="button" onClick={handleActivateQuest} disabled={hasActivePriority} className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold py-3 rounded-lg transition shadow-lg disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed">Activate Quest Now</button>
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
};

const SettingsModal = ({ isOpen, onClose, history }) => {
    const [activeTab, setActiveTab] = useState('About');
    if (!isOpen) return null;
    const tabs = ['About', 'History'];
    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-gray-800/80 backdrop-blur-xl border border-white/20 w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl p-8 text-white flex flex-col">
                <div className="flex justify-between items-center mb-6 flex-shrink-0"><h2 className="text-2xl font-extrabold">Settings & Info</h2><button onClick={onClose} className="text-gray-400 hover:text-white"><X/></button></div>
                <div className="flex border-b border-white/20 mb-6 flex-shrink-0">{tabs.map(tab => <button key={tab} onClick={() => setActiveTab(tab)} className={`py-2 px-4 text-sm font-medium transition-colors ${activeTab === tab ? 'border-b-2 border-purple-500 text-white' : 'text-gray-400 hover:text-white'}`}>{tab}</button>)}</div>
                <div className="flex-grow overflow-y-auto pr-2 custom-scrollbar">
                    {activeTab === 'History' && <TaskHistoryModalContent history={history} />}
                    {activeTab === 'About' && <AboutContent />}
                </div>
            </div>
        </div>
    );
};
const AboutContent = () => (
    <div className="space-y-6 text-gray-300 prose prose-invert prose-p:text-gray-300 prose-headings:text-white max-w-none">
        <h3 className="text-2xl font-extrabold">About Task Quest</h3>
        <p>Welcome to Task Quest, a gamified task manager designed to make productivity engaging and rewarding. By transforming your to-do list into a role-playing game, Task Quest helps you build habits, stay accountable, and feel a sense of accomplishment every day.</p>
        <h4 className="text-xl font-extrabold text-purple-300">How It Works: The Core Loop</h4>
        <ol><li><strong>Add Your Quests:</strong> Use the "Add New Quest" button to create your daily quests. You can create three types of tasks.</li><li><strong>Complete and Earn XP:</strong> Finish tasks to earn Experience Points (XP). Miss a task, and you'll lose a point and need to explain why, promoting accountability.</li><li><strong>Level Up:</strong> As you earn XP, you'll level up! Each new level requires more XP, making your progress a rewarding challenge.</li><li><strong>The Daily Reset:</strong> At the start of each new day, the app will automatically prompt you to review the previous day's quests.</li><li><strong>Maintain Your Streak:</strong> Complete all your tasks for the day to increase your daily streak, unlocking special achievements.</li></ol>
        <h4 className="text-xl font-extrabold text-purple-300">Understanding Task Types</h4>
        <ul><li><strong>One-Time Tasks:</strong> Simple to-do items for the current day only. Perfect for spontaneous or unique tasks. (+2 XP)</li><li><strong>Repeating Tasks:</strong> Set tasks that appear automatically on specific days of the week (e.g., "Workout" every Mon, Wed, Fri). You can skip these on a given day without penalty if needed. (+2 XP)</li><li><strong>Priority Tasks:</strong> These are your multi-day "boss battles." Add them to a personal pool, and when you're ready, draw one from the shuffling card deck. These appear at the top of your list and are worth more XP. (+5 XP)</li></ul>
        <h4 className="text-xl font-extrabold text-purple-300">Why Use Task Quest?</h4>
        <p>Task Quest is built on the idea that motivation is key to productivity. By providing clear goals, instant feedback (XP and levels), and long-term rewards (trophies and streaks), the app helps you stay engaged with your goals. It's not just about what you have to do; it's about the adventure of doing it.</p>
        <p>Good luck, adventurer!</p>
    </div>
);
const TaskHistoryModalContent = ({ history }) => (
    <div><h3 className="text-xl font-extrabold mb-4 text-green-300">Quest History</h3><div className="space-y-3">{history.length > 0 ? history.map(task => (<div key={task.id} className={`p-3 rounded-lg border ${task.status === 'completed' ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'}`}><div className="flex justify-between items-start"><div className="flex items-start">{task.status === 'completed' ? <CheckCircle className="text-green-500 mt-1 mr-3 flex-shrink-0" /> : <XCircle className="text-red-500 mt-1 mr-3 flex-shrink-0" />}<div><p className="font-semibold">{task.text || task.title}</p><p className="text-sm text-gray-400">{new Date(task.completedAt?.seconds * 1000).toLocaleDateString()}</p></div></div>{task.isWeekly && <span className="text-xs font-bold bg-purple-500 text-white px-2 py-1 rounded-full flex-shrink-0">PRIORITY</span>}</div>{task.status === 'missed' && task.remark && (<p className="text-sm text-gray-300 mt-2 pl-8 border-l-2 border-gray-600 ml-3 italic">"{task.remark}"</p>)}</div>)) : <p className="text-gray-500 text-center py-8">No quest history yet.</p>}</div></div>
);

const WeeklyTaskSelector = ({ onSelect, hasWeeklyTask, tasksFromPool, onDeleteFromPool }) => {
    const [shuffleState, setShuffleState] = useState({ phase: 'idle', cards: [] });
    const [deleting, setDeleting] = useState(false);
    const [selectedToDelete, setSelectedToDelete] = useState([]);

    useEffect(() => { 
        if (!hasWeeklyTask) { 
            const newCards = [...tasksFromPool].sort(() => 0.5 - Math.random()).slice(0, Math.min(tasksFromPool.length, 5));
            setShuffleState({ phase: 'idle', cards: newCards.map(c => ({ ...c, isFlipped: true })) });
        } 
    }, [hasWeeklyTask, tasksFromPool]);

    const handleShuffleClick = () => { 
        if (shuffleState.phase !== 'idle' || deleting) return;
        setShuffleState(s => ({ ...s, cards: s.cards.map(c => ({...c, isFlipped: false})) }));
        setTimeout(() => setShuffleState(s => ({ ...s, phase: 'gathering' })), 500);
        setTimeout(() => {
            setShuffleState(s => {
                const shuffled = [...s.cards].sort(() => 0.5 - Math.random());
                return { ...s, phase: 'dealing', cards: shuffled };
            });
        }, 1200);
        setTimeout(() => setShuffleState(s => ({ ...s, phase: 'idle' })), 2000);
    };

    const handleCardClick = (card) => {
        if (deleting) {
            setSelectedToDelete(prev => prev.includes(card.id) ? prev.filter(id => id !== card.id) : [...prev, card.id]);
            return;
        }
        if (shuffleState.phase !== 'idle' || shuffleState.cards.every(c => c.isFlipped)) return;
        setShuffleState(s => ({ ...s, cards: s.cards.map(c => ({ ...c, isFlipped: c.id === card.id })) })); 
        setTimeout(() => onSelect(card), 2000);
    };

    const handleDelete = () => {
        onDeleteFromPool(selectedToDelete);
        setSelectedToDelete([]);
        setDeleting(false);
    };
    
    const getCardStyle = (index, phase, count) => {
        let transform = '';
        if (phase === 'gathering') {
            transform = `translateX(0px) translateY(10px) rotate(0deg) scale(1)`;
        } else {
            const offset = (index - Math.floor(count / 2)) * 140;
            transform = `translateX(${offset}px) rotate(0deg) scale(1)`;
        }
        return { transform, transition: 'transform 0.7s cubic-bezier(0.25, 1, 0.5, 1)' };
    };
    
    if (hasWeeklyTask) return <div className="bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-2xl mt-8 text-center"><h3 className="text-lg font-semibold text-white mb-2">Priority Quest Active</h3><p className="text-gray-300">Complete it to draw a new one!</p></div>;
    
    if (tasksFromPool.length === 0) return <div className="bg-white/10 backdrop-blur-md border border-white/20 p-6 rounded-2xl mt-8 text-center shadow-lg"><h3 className="text-xl font-semibold text-white mb-2">No Priority Quests Available</h3><p className="text-gray-400 mb-6">Add one via 'Add New Quest' to see it here.</p></div>;
    
    const isShuffleReady = shuffleState.cards.every(c => c.isFlipped);
    
    return (
        <div className="bg-white/10 backdrop-blur-md border border-white/20 p-6 rounded-2xl mt-8 text-center shadow-lg">
            <h3 className="text-xl font-semibold text-white mb-2">{!isShuffleReady ? 'Choose Your Priority Quest!' : 'Available Priority Quests'}</h3>
            <p className="text-gray-300 mb-6">{!isShuffleReady ? 'Pick a card.' : 'Hit shuffle to begin!'}</p>
            <div className="relative flex justify-center items-center h-52 mb-6">
                {shuffleState.cards.map((card, index) => (
                    <div 
                        key={card.id} 
                        className="w-32 h-44 absolute" 
                        style={getCardStyle(index, shuffleState.phase, shuffleState.cards.length)}
                        onClick={() => handleCardClick(card)}
                    >
                        <div className={`relative w-full h-full preserve-3d transition-transform duration-700 ${!isShuffleReady || deleting ? 'cursor-pointer' : ''} ${card.isFlipped ? 'rotate-y-180' : ''}`}>
                            <div className="absolute w-full h-full backface-hidden bg-gradient-to-br from-purple-600 to-indigo-700 rounded-lg flex items-center justify-center p-2 shadow-lg border-2 border-purple-400/50"><Swords className="text-yellow-300" size={48} /></div>
                            <div className={`absolute w-full h-full backface-hidden bg-gray-700/80 backdrop-blur-lg border-2 ${selectedToDelete.includes(card.id) ? 'border-red-500' : 'border-white/20'} rounded-lg flex flex-col overflow-hidden rotate-y-180 shadow-2xl`}>
                                <div className="bg-black/20 px-3 py-2 border-b border-white/20">
                                    <h4 className="font-bold text-yellow-300 text-sm whitespace-normal leading-tight">{card.title}</h4>
                                </div>
                                <div className="p-3 flex-grow flex items-center justify-center">
                                    <p className="text-gray-300 text-xs text-center">{card.description}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <div className="flex justify-center items-center gap-4">
                {deleting ? (
                    <>
                        <button onClick={() => { setDeleting(false); setSelectedToDelete([]); }} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-6 rounded-lg transition">Cancel</button>
                        <button onClick={handleDelete} disabled={selectedToDelete.length === 0} className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-6 rounded-lg transition disabled:bg-red-900 disabled:cursor-not-allowed">Delete Selected</button>
                    </>
                ) : (
                    <>
                        <button onClick={handleShuffleClick} disabled={shuffleState.phase !== 'idle' || !isShuffleReady} className="bg-white/20 hover:bg-white/30 text-white font-bold py-2 px-6 rounded-lg transition disabled:bg-gray-500/50 disabled:cursor-not-allowed flex items-center gap-2 mx-auto shadow-md"><Shuffle size={16} />{shuffleState.phase === 'idle' ? 'Shuffle Cards' : 'Shuffling...'}</button>
                        <button onClick={() => setDeleting(true)} className="absolute bottom-4 right-4 p-2 text-gray-400 hover:text-white rounded-full bg-black/30 hover:bg-black/50 transition-colors"><Trash2 size={16} /></button>
                    </>
                )}
            </div>
            {!isShuffleReady && shuffleState.cards.some(c=>c.isFlipped) && <p className="text-green-400 mt-4 animate-pulse">New priority quest added!</p>}
        </div>
    );
};

const TrophyDrawer = ({ stats, onClose }) => { 
    const allAchievements = useMemo(() => { 
        const taskAchievements = ACHIEVEMENTS.tasks.map(ach => ({...ach, unlocked: stats.completedTasksCount >= ach.count })); 
        const streakAchievements = ACHIEVEMENTS.streaks.map(ach => ({...ach, unlocked: stats.streak >= ach.count })); 
        const championUnlocked = stats.completedTasksCount >= CHAMPION_TROPHY.count; 
        return [
            {...CHAMPION_TROPHY, unlocked: championUnlocked, type: 'Champion'}, 
            ...taskAchievements.map(a => ({...a, type: 'Tasks'})), 
            ...streakAchievements.map(a => ({...a, type: 'Streaks'}))
        ]; 
    }, [stats]); 
    
    const unlockedCount = allAchievements.filter(a => a.unlocked).length; 
    const totalCount = allAchievements.length; 
    const ChampionIcon = allAchievements[0].icon; 
    
    return (
        // Outer div closes drawer
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex justify-end" onClick={onClose}>
            {/* Inner div contains content and stops click propagation */}
            <div 
                className="bg-gray-800/80 backdrop-blur-xl border-l border-white/20 w-full max-w-md h-full shadow-2xl p-6 overflow-y-auto text-white custom-scrollbar" 
                onClick={e => e.stopPropagation()}
            >
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-extrabold">Trophy Room</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white"><X/></button>
                </div>
                <div className="bg-black/20 p-4 rounded-xl mb-6">
                    <p className="text-lg">Achievements Unlocked: <span className="font-bold text-yellow-400">{unlockedCount} / {totalCount}</span></p>
                    <div className="w-full bg-black/20 rounded-full h-2.5 mt-2 overflow-hidden">
                        <div className="bg-yellow-400 h-2.5 rounded-full" style={{width: `${(unlockedCount/totalCount)*100}%`}}></div>
                    </div>
                </div>
                <h3 className="text-xl font-extrabold mb-3 text-yellow-300">Champion</h3>
                <div className={`flex items-center p-4 rounded-lg mb-4 transition-opacity ${allAchievements[0].unlocked ? 'bg-yellow-500/20 opacity-100' : 'bg-white/10 opacity-50'}`}>
                    <ChampionIcon size={40} style={{ color: allAchievements[0].unlocked ? allAchievements[0].color : 'gray' }} className="mr-4" />
                    <div>
                        <p className="font-bold">{allAchievements[0].name}</p>
                        <p className="text-sm text-gray-400">{allAchievements[0].description}</p>
                    </div>
                </div>
                <h3 className="text-xl font-extrabold mb-3 text-purple-300">Tasks Completed</h3>
                <div className="grid grid-cols-1 gap-3">
                    {allAchievements.filter(a => a.type === 'Tasks').map(ach => { 
                        const Icon = ach.icon; 
                        return (
                            <div key={ach.name} className={`flex items-center p-3 rounded-lg transition-opacity ${ach.unlocked ? 'bg-white/10 opacity-100' : 'bg-black/20 opacity-50'}`}>
                                <Icon size={24} style={{color: ach.unlocked ? ach.color : 'gray'}} className="mr-3" />
                                <p className="flex-grow">{ach.name}</p>
                                <p className="text-sm text-gray-400">{ach.count} Quests</p>
                            </div>
                        )
                    })}
                </div>
                <h3 className="text-xl font-extrabold my-3 text-green-300">Consecutive Days</h3>
                <div className="grid grid-cols-1 gap-3">
                    {allAchievements.filter(a => a.type === 'Streaks').map(ach => { 
                        const Icon = ach.icon; 
                        return (
                            <div key={ach.name} className={`flex items-center p-3 rounded-lg transition-opacity ${ach.unlocked ? 'bg-white/10 opacity-100' : 'bg-black/20 opacity-50'}`}>
                                <Icon size={24} style={{color: ach.unlocked ? ach.color : 'gray'}} className="mr-3" />
                                <p className="flex-grow">{ach.name}</p>
                                <p className="text-sm text-gray-400">{ach.count} Days</p>
                            </div>
                        )
                    })}
                </div>
            </div>
        </div>
    ); 
};

const NextDayReviewModal = ({ lastTasks, onStartDay }) => {
    const [remark, setRemark] = useState('');
    const missedTasks = useMemo(() => lastTasks.filter(task => !task.isComplete), [lastTasks]);
    
    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-gray-800/80 backdrop-blur-xl border border-white/20 w-full max-w-lg rounded-2xl shadow-2xl p-8 text-white">
                <h2 className="text-2xl font-extrabold mb-2">Next Day Review</h2>
                <p className="text-gray-400 mb-6">Let's review yesterday's progress.</p>
                <div className="space-y-4 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                    {lastTasks.map(task => (
                        <div key={task.id} className={`flex items-start p-3 rounded-lg border ${task.isComplete ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'}`}>
                            {task.isComplete ? <CheckCircle className="text-green-500 mt-1 mr-3 flex-shrink-0" /> : <XCircle className="text-red-500 mt-1 mr-3 flex-shrink-0" />}
                            <p className={`${task.isComplete ? 'text-gray-400 line-through' : ''}`}>{task.text}</p>
                        </div>
                    ))}
                </div>
                {missedTasks.length > 0 && (
                    <div className="mt-4">
                        <label className="block text-sm font-medium text-gray-300 mb-2">Reason for missed tasks (optional)</label>
                        <textarea 
                            value={remark} 
                            onChange={(e) => setRemark(e.target.value)}
                            placeholder="e.g., I was busy with other work..."
                            className="w-full bg-black/20 border border-white/20 rounded-md p-2 text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                            rows="2"
                        ></textarea>
                    </div>
                )}
                <button onClick={() => onStartDay(missedTasks, remark)} className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold py-3 rounded-lg mt-6 transition shadow-lg">Start My Day</button>
            </div>
        </div>
    );
};
        
// --- Main App Component ---
export default function App() {
    const [userId, setUserId] = useState(null);
    const [tasks, setTasks] = useState([]);
    const [stats, setStats] = useState({ points: 0, streak: 0, completedTasksCount: 0, lastLogin: new Date().toISOString().split('T')[0], level: 1, xpAtLevelStart: 0 });
    const [weeklyTaskPool, setWeeklyTaskPool] = useState([]);
    const [repeatingTaskPool, setRepeatingTaskPool] = useState([]);
    const [taskCompletions, setTaskCompletions] = useState([]);
    const [taskHistory, setTaskHistory] = useState([]);
    const [isLoading, setIsLoading] = useState(true); // Tracks DATA loading
    const [isAnimationComplete, setIsAnimationComplete] = useState(false); // Tracks LOADER animation
    const [simulatedDate, setSimulatedDate] = useState(() => new Date());
    
    const [showTrophyDrawer, setShowTrophyDrawer] = useState(false);
    const [showReview, setShowReview] = useState(false);
    const [lastDayTasks, setLastDayTasks] = useState([]);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [showAddTaskModal, setShowAddTaskModal] = useState(false);
    const [processingTaskId, setProcessingTaskId] = useState(null);
    const [xpToAdd, setXpToAdd] = useState(10);


    const getTodayDateString = useCallback(() => simulatedDate.toISOString().split('T')[0], [simulatedDate]);
    const getYesterdayDateString = useCallback(() => {
        const yesterday = new Date(simulatedDate);
        yesterday.setDate(yesterday.getDate - 1);
        return yesterday.toISOString().split('T')[0];
    }, [simulatedDate]);

    // Effect: Handle Firebase Authentication
    useEffect(() => {
        // This is the correct auth flow for this environment
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                setUserId(user.uid);
            } else { 
                try { 
                    // Use the globally provided token
                    if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                        await signInWithCustomToken(auth, __initial_auth_token);
                    } else {
                        // Fallback for local testing
                        await signInAnonymously(auth);
                    }
                } catch (error) { 
                    console.error("Authentication failed:", error); 
                    // If auth fails, we may not get a user, but we should still stop "loading"
                    // The onAuthStateChanged will likely fire again with `user=null`
                } 
            }
        });
        return () => unsubscribe();
    }, []); // Runs once

    // Effect: Fetch data and set up listeners
    useEffect(() => {
        if (!userId) return; // Wait for user

        // All database paths use `artifacts/${appId}`
        const userStatsRef = doc(db, `artifacts/${appId}/users/${userId}/stats/main`);
        const tasksColRef = collection(db, `artifacts/${appId}/users/${userId}/tasks`);
        const weeklyPoolColRef = collection(db, `artifacts/${appId}/users/${userId}/weeklyTaskPool`);
        const repeatingTasksColRef = collection(db, `artifacts/${appId}/users/${userId}/repeatingTasks`);
        const completionsColRef = collection(db, `artifacts/${appId}/users/${userId}/taskCompletions`);
        const historyColRef = collection(db, `artifacts/${appId}/users/${userId}/taskHistory`);

        // Fetch initial stats
        const fetchInitialData = async () => {
            // FIXED: Added try...catch...finally
            try { 
                const statsSnap = await getDoc(userStatsRef);
                let userStats = statsSnap.exists() 
                    ? statsSnap.data() 
                    : { points: 0, streak: 0, completedTasksCount: 0, lastLogin: getTodayDateString(), level: 1, xpAtLevelStart: 0 };
                
                if (!statsSnap.exists()) {
                    await setDoc(userStatsRef, userStats);
                }
                
                setStats(userStats);
                
                const today = getTodayDateString();
                if (userStats.lastLogin && userStats.lastLogin < today) {
                    // This is fine, it just means they are on a new day.
                }
            } catch (error) {
                console.error("CRITICAL: Error fetching initial data:", error);
                // Set default stats so the app can at least run
                setStats({ points: 0, streak: 0, completedTasksCount: 0, lastLogin: getTodayDateString(), level: 1, xpAtLevelStart: 0 });
            } finally {
                // This is the critical fix. It ensures isLoading is set to false
                // even if the try block fails, preventing the white screen.
                setIsLoading(false); 
            }
        };
        fetchInitialData();

        // Set up real-time listeners
        const unsubscribers = [
            onSnapshot(tasksColRef, (snapshot) => {
                setTasks(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
            }, (error) => console.error("Tasks listener error:", error)),
            
            onSnapshot(userStatsRef, (d) => {
                if (d.exists()) setStats(d.data())
            }, (error) => console.error("Stats listener error:", error)),
            
            onSnapshot(weeklyPoolColRef, (s) => {
                setWeeklyTaskPool(s.docs.map(d=>({id: d.id, ...d.data()})))
            }, (error) => console.error("Weekly Pool listener error:", error)),
            
            onSnapshot(repeatingTasksColRef, (s) => {
                setRepeatingTaskPool(s.docs.map(d=>({id: d.id, ...d.data()})))
            }, (error) => console.error("Repeating Tasks listener error:", error)),
            
            onSnapshot(query(completionsColRef, where("day", "==", getTodayDateString())), (s) => {
                setTaskCompletions(s.docs.map(d=>d.data()))
            }, (error) => console.error("Completions listener error:", error)),
            
            onSnapshot(query(historyColRef, orderBy("completedAt", "desc")), (s) => {
                setTaskHistory(s.docs.map(d=>({id:d.id, ...d.data()})))
            }, (error) => console.error("History listener error:", error)),
        ];

        // Cleanup listeners on unmount
        return () => unsubscribers.forEach(unsub => unsub());
    }, [userId, getTodayDateString]); 
    
    // --- Firestore Handlers ---
    // All functions use the `artifacts/${appId}` prefix

    const handleAddTask = async (text) => {
        try {
            await addDoc(collection(db, `artifacts/${appId}/users/${userId}/tasks`), { 
                text, 
                isComplete: false, 
                isWeekly: false, 
                isRepeating: false, 
                createdAt: Timestamp.now(), 
                day: getTodayDateString() 
            });
        } catch (error) {
            console.error("Error adding task:", error);
        }
    };

    const handleAddRepeatingTask = async (taskData) => {
        try {
            await addDoc(collection(db, `artifacts/${appId}/users/${userId}/repeatingTasks`), { 
                ...taskData, 
                createdAt: Timestamp.now(), 
                skippedOn: []
            });
        } catch (error) {
            console.error("Error adding repeating task:", error);
        }
    };

    const handleAddWeeklyPoolTask = async (taskData) => {
        try {
            await addDoc(collection(db, `artifacts/${appId}/users/${userId}/weeklyTaskPool`), taskData);
        } catch (error) {
            console.error("Error adding to weekly pool:", error);
        }
    };
    
    const handleActivatePriorityTask = async (card) => {
        if (tasks.some(t => t.isWeekly && !t.isComplete)) {
            alert("Please complete your active priority quest first.");
            return; 
        }
        try {
            const endDate = new Date(simulatedDate); 
            endDate.setDate(endDate.getDate() + (Number(card.duration) - 1));
            
            await addDoc(collection(db, `artifacts/${appId}/users/${userId}/tasks`), { 
                text: card.title, 
                isComplete: false, 
                isWeekly: true, 
                createdAt: Timestamp.now(), 
                endDate: Timestamp.fromDate(endDate), 
                duration: card.duration 
            });
        } catch (error) {
            console.error("Error activating priority task:", error);
        }
    };
    
    const handleSelectWeeklyTask = (card) => {
        handleActivatePriorityTask(card);
    };

    const handleToggleTask = async (taskId, isComplete, isWeekly, isRepeating) => {
        if (processingTaskId) return; 
        setProcessingTaskId(taskId);
        
        try {
            const statsRef = doc(db, `artifacts/${appId}/users/${userId}/stats/main`);
            const batch = writeBatch(db);

            const pointsChange = isComplete ? -2 : 2; 
            const completedCountChange = isComplete ? -1 : 1;
            const newPoints = Math.max(stats.xpAtLevelStart || 0, (stats.points || 0) + pointsChange);
            const today = getTodayDateString();

            let levelUpData = {};
            if (pointsChange > 0) {
                 const levelCheck = checkForLevelUp(newPoints, stats);
                 if (levelCheck) {
                     levelUpData = { level: levelCheck.level, xpAtLevelStart: levelCheck.xpAtLevelStart };
                 }
            }

            if (isRepeating) {
                const completionId = `${taskId}_${today}`;
                const completionRef = doc(db, `artifacts/${appId}/users/${userId}/taskCompletions/${completionId}`);
                if (isComplete) {
                    batch.delete(completionRef); 
                } else {
                    batch.set(completionRef, { repeatingTaskId: taskId, day: today, isComplete: true });
                }
                batch.update(statsRef, { points: newPoints, completedTasksCount: increment(completedCountChange), ...levelUpData });
            
            } else if (isWeekly && !isComplete) {
                const taskRef = doc(db, `artifacts/${appId}/users/${userId}/tasks/${taskId}`);
                const taskDoc = await getDoc(taskRef);
                if (!taskDoc.exists()) return;
                
                const taskData = taskDoc.data();
                
                batch.set(doc(collection(db, `artifacts/${appId}/users/${userId}/taskHistory`)), { ...taskData, status: 'completed', completedAt: Timestamp.now() });
                
                const poolQuery = query(collection(db, `artifacts/${appId}/users/${userId}/weeklyTaskPool`), where("title", "==", taskData.text));
                const poolSnap = await getDocs(poolQuery);
                poolSnap.forEach(d => batch.delete(d.ref));
                
                batch.delete(taskRef);
                
                const priorityPoints = 5; 
                const finalPoints = (stats.points || 0) + priorityPoints;
                const finalLevelCheck = checkForLevelUp(finalPoints, stats);
                if (finalLevelCheck) {
                    levelUpData = { level: finalLevelCheck.level, xpAtLevelStart: finalLevelCheck.xpAtLevelStart };
                }
                batch.update(statsRef, { points: increment(priorityPoints), completedTasksCount: increment(1), ...levelUpData });
            
            } else {
                const taskRef = doc(db, `artifacts/${appId}/users/${userId}/tasks/${taskId}`);
                batch.update(taskRef, { isComplete: !isComplete });
                batch.update(statsRef, { points: newPoints, completedTasksCount: increment(completedCountChange), ...levelUpData });
            }
            
            await batch.commit();
        } catch (error) {
            console.error("Error toggling task:", error);
        } finally {
            setProcessingTaskId(null); 
        }
    };

    const handleSkipRepeatingTask = async (taskId) => {
        try {
            const taskRef = doc(db, `artifacts/${appId}/users/${userId}/repeatingTasks/${taskId}`);
            await updateDoc(taskRef, { skippedOn: arrayUnion(getTodayDateString()) });
        } catch (error) {
            console.error("Error skipping task:", error);
        }
    };

    const handleStartDay = async (missedTasks, remark) => {
        try {
            let newStreak;
            if (missedTasks.length > 0) {
                newStreak = 0; 
            } else if (lastDayTasks.length > 0) {
                newStreak = (stats.streak || 0) + 1;
            } else {
                newStreak = 0; 
            }

            const pointsDeduction = missedTasks.length;
            const newPoints = Math.max(stats.xpAtLevelStart || 0, (stats.points || 0) - pointsDeduction);
            
            const statsRef = doc(db, `artifacts/${appId}/users/${userId}/stats/main`);
            const batch = writeBatch(db);
            
            lastDayTasks.forEach(task => {
                const historyRef = doc(collection(db, `artifacts/${appId}/users/${userId}/taskHistory`));
                const taskData = { ...task };
                const isMissed = !task.isComplete;
                const originalTaskId = task.id; 
                delete taskData.id; 
                
                batch.set(historyRef, { 
                    ...taskData, 
                    status: isMissed ? 'missed' : 'completed', 
                    remark: isMissed ? remark : '', 
                    completedAt: Timestamp.now() 
                });
                
                if (!task.isRepeating) {
                    batch.delete(doc(db, `artifacts/${appId}/users/${userId}/tasks`, originalTaskId));
                }
            });
            
            const nextDay = new Date(simulatedDate);
            nextDay.setDate(nextDay.getDate() + 1);

            batch.set(statsRef, { 
                streak: newStreak, 
                points: newPoints, 
                lastLogin: nextDay.toISOString().split('T')[0] 
            }, { merge: true });
            
            await batch.commit();
            
            setSimulatedDate(nextDay);
            
        } catch (error) { 
            console.error("Failed to start new day:", error); 
        } finally { 
            setShowReview(false); 
        }
    };

    const handleDeleteActiveTask = async (id) => {
        try {
            await deleteDoc(doc(db, `artifacts/${appId}/users/${userId}/tasks/${id}`));
        } catch (error) {
            console.error("Error deleting active task:", error);
        }
    };

    const handleDeleteWeeklyPoolTasks = async (ids) => {
        try {
            const batch = writeBatch(db);
            ids.forEach(id => {
                const docRef = doc(db, `artifacts/${appId}/users/${userId}/weeklyTaskPool`, id);
                batch.delete(docRef);
            });
            await batch.commit();
        } catch (error) {
            console.error("Error deleting pool tasks:", error);
        }
    };

    
    const handleNextDay = async () => {
        const today = getTodayDateString();
        const dayOfWeek = simulatedDate.getDay();
        
        const oneTimeDaily = tasks.filter(t => !t.isWeekly && t.day === today);
        
        const todaysRepeating = repeatingTaskPool
            .filter(t => t.days.includes(dayOfWeek) && !t.skippedOn?.includes(today)) 
            .map(t => ({ 
                id: t.id, 
                text: t.text, 
                isRepeating: true, 
                isWeekly: false,
                isComplete: taskCompletions.some(c => c.repeatingTaskId === t.id) 
            }));
        
        const dueWeekly = tasks.filter(t => {
            if (!t.isWeekly || t.isComplete || !t.endDate) return false;
            const endDate = t.endDate.toDate();
            endDate.setHours(23, 59, 59, 999); 
            return endDate <= simulatedDate; 
        });

        const allReviewTasks = [...oneTimeDaily, ...todaysRepeating, ...dueWeekly];

        if (allReviewTasks.length > 0) {
            setLastDayTasks(allReviewTasks);
            setShowReview(true);
        } else {
            try {
                const statsRef = doc(db, `artifacts/${appId}/users/${userId}/stats/main`);
                const newStreak = 0; 
                const nextDay = new Date(simulatedDate);
                nextDay.setDate(nextDay.getDate() + 1);
                
                await setDoc(statsRef, { 
                    streak: newStreak, 
                    lastLogin: nextDay.toISOString().split('T')[0] 
                }, { merge: true });
                
                setSimulatedDate(nextDay);
            } catch (error) {
                console.error("Error handling next day (no tasks):", error);
            }
        }
    };

    const handleAddXp = async () => {
        const amount = parseInt(xpToAdd, 10);
        if (isNaN(amount) || amount <= 0) return;

        try {
            const newPoints = (stats.points || 0) + amount;
            let levelUpData = {};
            
            let currentLevelStats = { level: stats.level, xpAtLevelStart: stats.xpAtLevelStart };
            let levelCheck = checkForLevelUp(newPoints, currentLevelStats);
            
            while(levelCheck) {
                levelUpData = { level: levelCheck.level, xpAtLevelStart: levelCheck.xpAtLevelStart };
                currentLevelStats = levelUpData;
                levelCheck = checkForLevelUp(newPoints, currentLevelStats);
            }

            const statsRef = doc(db, `artifacts/${appId}/users/${userId}/stats/main`);
            await updateDoc(statsRef, {
                points: increment(amount), 
                ...levelUpData 
            });
        } catch (error) {
            console.error("Error adding XP:", error);
        }
    };

    // --- Memos ---
    const dailyTasks = useMemo(() => {
        const today = getTodayDateString(); 
        const dayOfWeek = simulatedDate.getDay();
        
        const oneTime = tasks.filter(t => !t.isWeekly && t.day === today);
        
        const repeating = repeatingTaskPool
            .filter(t => t.days.includes(dayOfWeek) && !t.skippedOn?.includes(today)) 
            .map(t => ({ 
                id: t.id, 
                text: t.text, 
                isRepeating: true, 
                isWeekly: false, 
                isComplete: taskCompletions.some(c => c.repeatingTaskId === t.id)
            }));
            
        return [...oneTime, ...repeating];
    }, [tasks, repeatingTaskPool, taskCompletions, getTodayDateString, simulatedDate]);

    const priorityTask = useMemo(() => tasks.find(t => t.isWeekly && !t.isComplete), [tasks]);
    
    const availablePoolTasks = useMemo(() => 
        weeklyTaskPool.filter(p => !priorityTask || p.title !== priorityTask.text), 
    [weeklyTaskPool, priorityTask]);
    
    const levelInfo = useMemo(() => calculateLevelInfo(stats), [stats]);
    
    const badgeInfo = useMemo(() => getBadgeInfo(levelInfo.level), [levelInfo.level]);
    
    const formattedDate = simulatedDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    // FIXED: This `useCallback` hook prevents the loader from
    // re-triggering its timer every time the app's data changes.
    const handleAnimationComplete = useCallback(() => {
        setIsAnimationComplete(true);
    }, []); // Empty array means this function is created only once.

    // --- Render ---

    // Show loader if data is loading OR animation isn't finished
    if (isLoading || !isAnimationComplete) {
        return <PortalLoader onComplete={handleAnimationComplete} />;
    }
    
    return (
        <React.Fragment>
            <div className="bg-gray-900 text-white min-h-screen font-sans p-4 sm:p-6 lg:p-8 relative overflow-hidden">
                <div className="absolute top-0 left-0 -translate-x-1/4 -translate-y-1/4 w-[800px] h-[800px] bg-purple-600/30 rounded-full filter blur-3xl opacity-50 animate-pulse"></div>
                <div className="absolute bottom-0 right-0 translate-x-1/4 translate-y-1/4 w-[800px] h-[800px] bg-blue-600/30 rounded-full filter blur-3xl opacity-50 animate-pulse animation-delay-4000"></div>

                <div className="max-w-3xl mx-auto relative z-10">
                    
                    {/* Modals and Drawers */}
                    {showReview && <NextDayReviewModal lastTasks={lastDayTasks} onStartDay={handleStartDay} />}
                    {showTrophyDrawer && <TrophyDrawer stats={stats} onClose={() => setShowTrophyDrawer(false)} />}
                    <SettingsModal 
                        isOpen={showSettingsModal} 
                        onClose={() => setShowSettingsModal(false)}
                        history={taskHistory}
                    />
                    <AddTaskModal 
                        isOpen={showAddTaskModal} 
                        onClose={() => setShowAddTaskModal(false)} 
                        onAddTask={handleAddTask} 
                        onAddRepeatingTask={handleAddRepeatingTask}
                        onAddPriorityToPool={handleAddWeeklyPoolTask}
                        onActivatePriorityTask={handleActivatePriorityTask}
                        hasActivePriority={!!priorityTask}
                        poolIsFull={weeklyTaskPool.length >= 5}
                    />
                    
                    <Header 
                        stats={stats} 
                        levelInfo={levelInfo}
                        badgeInfo={badgeInfo}
                        onTrophyDrawerOpen={() => setShowTrophyDrawer(true)} 
                        onSettingsOpen={() => setShowSettingsModal(true)}
                        onNextDay={handleNextDay}
                        currentDate={formattedDate}
                    />

                    <main>
                        <div className="bg-white/10 backdrop-blur-md border border-white/20 p-4 sm:p-6 rounded-2xl shadow-lg">
                            <h2 className="text-xl font-extrabold mb-4 text-purple-300">Today's Quests</h2>
                            <div className="space-y-3">
                                {priorityTask && <TaskItem key={priorityTask.id} task={priorityTask} onToggle={handleToggleTask} onDelete={handleDeleteActiveTask} simulatedDate={simulatedDate} processingId={processingTaskId} />}
                                {dailyTasks.length > 0 ? (
                                    dailyTasks.map(task => <TaskItem key={task.id} task={task} onToggle={handleToggleTask} onSkip={task.isRepeating ? handleSkipRepeatingTask : null} simulatedDate={simulatedDate} processingId={processingTaskId} />)
                                ) : (
                                    <p className="text-gray-400 text-center py-4">No quests for today. Add one!</p>
                                )}
                            </div>
                            <button onClick={() => setShowAddTaskModal(true)} className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white p-3 mt-6 rounded-lg flex items-center justify-center gap-2 transition shadow-lg hover:shadow-purple-500/50">
                                <Plus size={20} /> Add New Quest
                            </button>
                        </div>
                        
                        <WeeklyTaskSelector 
                            onSelect={handleSelectWeeklyTask} 
                            hasWeeklyTask={!!priorityTask} 
                            tasksFromPool={availablePoolTasks} 
                            onDeleteFromPool={handleDeleteWeeklyPoolTasks} 
                        />
                    </main>
                    
                    <footer className="text-center text-gray-500 mt-8 text-sm">
                        <p>User ID: {userId || '...loading'}</p>
                        <div className="mt-4 flex justify-center gap-2 items-center">
                            <input type="number" value={xpToAdd} onChange={(e) => setXpToAdd(e.target.value)} placeholder="Add XP" className="bg-gray-700 text-white rounded px-2 py-1 w-24 text-center" />
                            <button onClick={handleAddXp} className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded">Add XP</button>
                        </div>
                    </footer>
                </div>
            </div>
            
            <style>{`
                body {
                    font-family: 'Inter', sans-serif;
                }
                .custom-scrollbar::-webkit-scrollbar { width: 8px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 4px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.3); }
                .preserve-3d{transform-style:preserve-3d;}
                .rotate-y-180{transform:rotateY(180deg);}
                .backface-hidden{backface-visibility:hidden;-webkit-backface-visibility:hidden;}
            `}</style>
        </React.Fragment>
    );
}