/**
 * Vocabulaire B2 Studio Pro - Full Application Logic
 * 9 Study Modes, Gamification (XP, Levels, Streak), Leitner Box System, Web Audio & Web Speech
 */

(function () {
  'use strict';

  // --- DATA SOURCE ---
  const data = window.VOCAB_DATA || { categories: [], vocabulary: [] };
  const allVocab = data.vocabulary;
  const categories = data.categories;

  // LocalStorage Keys
  const STORAGE_KEY = 'vocab_b2_user_progress_v2';
  const THEME_KEY = 'vocab_b2_theme';

  // State
  const state = {
    currentTab: 'typing',
    currentTopic: 'all',
    soundEnabled: true,
    ttsSpeed: 1.0,
    theme: localStorage.getItem(THEME_KEY) || 'dark',

    // Gamification & Progress
    progress: {
      xp: 0,
      level: 1,
      streak: 1,
      lastActiveDate: new Date().toISOString().slice(0, 10),
      mastered: [], // array of vocab IDs
      learning: [], // array of vocab IDs
      starred: [],  // array of vocab IDs
      leitner: {},  // wordId -> box level (1..4)
      sprintHighScore: 0,
      quizStats: {
        totalTaken: 0,
        totalCorrect: 0,
        totalQuestions: 0
      }
    },

    // 1. Flashcards State
    fc: {
      items: [],
      currentIndex: 0,
      isFlipped: false,
      direction: 'fr-vi',
      autoPlayTimer: null,
      isAutoPlaying: false
    },

    // 2. Quiz State
    quiz: {
      items: [],
      currentIndex: 0,
      mode: 'fr-to-vi',
      timeLimit: 15,
      timerInterval: null,
      timeLeft: 15,
      score: 0,
      streak: 0,
      wrongAnswers: [],
      hasAnswered: false
    },

    // 3. Listening State
    listening: {
      items: [],
      currentIndex: 0,
      streak: 0,
      hasAnswered: false
    },

    // 4. Typing & Dictée State
    typing: {
      items: [],
      currentIndex: 0,
      correctCount: 0,
      retryCount: 0,
      revealedCount: 0,
      mode: 'normal', // 'normal' or 'dictee'
      smartAccents: true,
      lenientAccents: false,
      meaningVisible: true,
      revealedLettersCount: 0,
      hasAnswered: false,
      isRevealed: false,
      mistakeQueue: []
    },

    // 5. Sprint 60s State
    sprint: {
      items: [],
      currentIndex: 0,
      currentQuestion: null, // { word, displayVi, isCorrect }
      timer: 60,
      timerInterval: null,
      score: 0,
      multiplier: 1,
      streak: 0,
      totalAnswered: 0,
      correctCount: 0,
      isRunning: false
    },

    // 6. Scramble / Anagram State
    scramble: {
      items: [],
      currentIndex: 0,
      targetWord: '',
      cleanLetters: [],
      availableTiles: [], // array of { id, char, used }
      slottedLetters: []  // array of { tileId, char } or null
    },

    // 7. Matching State
    matching: {
      cards: [],
      firstCard: null,
      secondCard: null,
      matchedPairs: 0,
      totalPairs: 6,
      tries: 0,
      timerSeconds: 0,
      timerInterval: null,
      isLocked: false
    },

    // 8. Explorer State
    explorer: {
      searchQuery: '',
      statusFilter: 'all'
    },

    // 9. Speaking / Pronunciation Error Detection & Shadowing State
    speaking: {
      items: [],
      currentIndex: 0,
      mode: 'ai', // 'ai' (SpeechRecognition fr-FR) or 'shadow' (MediaRecorder Shadowing)
      sourceMode: 'topic', // 'topic' or 'confusable'
      correctCount: 0,
      retryCount: 0,
      mistakeQueue: [],
      isListening: false,
      isRecording: false,
      isQuickRecordMode: false,
      isPlayingCompare: false,
      autoCompareOnWrong: true,
      autoNextOnCorrect: true,
      lastTranscript: '',
      lastAlternatives: [],
      recordedAudioUrl: null,
      recognition: null,
      mediaRecorder: null,
      mediaStream: null,
      audioChunks: [],
      activeAudioEl: null,
      autoNextTimer: null,
      compareSessionId: 0
    }
  };

  // --- PROGRESS PERSISTENCE & STREAK ---
  function loadProgress() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        state.progress = {
          xp: parsed.xp || 0,
          level: parsed.level || 1,
          streak: parsed.streak || 1,
          lastActiveDate: parsed.lastActiveDate || new Date().toISOString().slice(0, 10),
          mastered: parsed.mastered || [],
          learning: parsed.learning || [],
          starred: parsed.starred || [],
          leitner: parsed.leitner || {},
          sprintHighScore: parsed.sprintHighScore || 0,
          quizStats: parsed.quizStats || { totalTaken: 0, totalCorrect: 0, totalQuestions: 0 }
        };
      }

      // Check daily streak
      const today = new Date().toISOString().slice(0, 10);
      const lastDate = state.progress.lastActiveDate;
      if (lastDate !== today) {
        const d1 = new Date(today);
        const d2 = new Date(lastDate);
        const diffDays = Math.round((d1 - d2) / (1000 * 3600 * 24));
        if (diffDays === 1) {
          state.progress.streak += 1;
        } else if (diffDays > 1) {
          state.progress.streak = 1;
        }
        state.progress.lastActiveDate = today;
        saveProgress();
      }
    } catch (e) {
      console.warn('Could not load progress', e);
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (e) {
      console.warn('Could not save progress', e);
    }
    updateXpDisplay();
    updateSummaryBadges();
  }

  // --- XP & LEVEL SYSTEM ---
  const LEVEL_TIERS = [
    { level: 1, minXp: 0, maxXp: 100, title: 'Học viên tập sự' },
    { level: 2, minXp: 100, maxXp: 250, title: 'Sơ cấp A2' },
    { level: 3, minXp: 250, maxXp: 500, title: 'Trung cấp B1' },
    { level: 4, minXp: 500, maxXp: 900, title: 'Bứt phá B2' },
    { level: 5, minXp: 900, maxXp: 1500, title: 'Cao cấp B2+' },
    { level: 6, minXp: 1500, maxXp: 99999, title: 'Bậc thầy Tiếng Pháp 👑' }
  ];

  function addXp(amount) {
    state.progress.xp += amount;
    const oldLevel = state.progress.level;

    let curTier = LEVEL_TIERS[0];
    for (const tier of LEVEL_TIERS) {
      if (state.progress.xp >= tier.minXp) {
        curTier = tier;
      }
    }
    state.progress.level = curTier.level;

    if (state.progress.level > oldLevel) {
      playFanfare();
      showToast(`🎉 CHÚC MỪNG! Bạn đã thăng cấp Level ${state.progress.level} (${curTier.title})!`, '⭐');
    }

    saveProgress();
  }

  function updateXpDisplay() {
    const xp = state.progress.xp;
    let curTier = LEVEL_TIERS[0];
    for (const tier of LEVEL_TIERS) {
      if (xp >= tier.minXp) curTier = tier;
    }

    const nextXp = curTier.maxXp;
    const prevXp = curTier.minXp;
    const percent = Math.min(100, Math.round(((xp - prevXp) / (nextXp - prevXp)) * 100));

    const userLevelBadgeEl = document.getElementById('userLevelBadge');
    if (userLevelBadgeEl) userLevelBadgeEl.textContent = `Lv.${curTier.level}`;
    const userRankTitleEl = document.getElementById('userRankTitle');
    if (userRankTitleEl) userRankTitleEl.textContent = curTier.title;
    const userCurrentXpEl = document.getElementById('userCurrentXp');
    if (userCurrentXpEl) userCurrentXpEl.textContent = xp;
    const userNextLevelXpEl = document.getElementById('userNextLevelXp');
    if (userNextLevelXpEl) userNextLevelXpEl.textContent = nextXp === 99999 ? 'MAX' : nextXp;
    const userXpFillEl = document.getElementById('userXpFill');
    if (userXpFillEl) userXpFillEl.style.width = `${percent}%`;
    const streakCountEl = document.getElementById('streakCount');
    if (streakCountEl) streakCountEl.textContent = state.progress.streak;

    const sprintHighScoreEl = document.getElementById('sprintHighScore');
    if (sprintHighScoreEl) sprintHighScoreEl.textContent = state.progress.sprintHighScore;
  }

  const isTouchDevice = () =>
    window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

  // --- WEB AUDIO SYNTHESIZER ---
  let audioCtx = null;
  function getAudioContext() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  // Unlock iOS Web Audio on first touch interaction
  window.addEventListener('touchstart', () => {
    if (state.soundEnabled) getAudioContext();
  }, { once: true, passive: true });

  function playTone(freq, type, duration, delay = 0) {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      setTimeout(() => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      }, delay * 1000);
    } catch (e) {}
  }

  function playSuccessSound() {
    playTone(523.25, 'sine', 0.12, 0);     // C5
    playTone(659.25, 'sine', 0.15, 0.08);  // E5
    playTone(783.99, 'sine', 0.25, 0.16);  // G5
  }

  function playWrongSound() {
    playTone(261.63, 'triangle', 0.15, 0); // C4
    playTone(220.00, 'triangle', 0.25, 0.1); // A3
  }

  function playFlipSound() {
    playTone(850, 'sine', 0.04, 0);
  }

  function playFanfare() {
    playTone(523.25, 'triangle', 0.15, 0);
    playTone(659.25, 'triangle', 0.15, 0.12);
    playTone(783.99, 'triangle', 0.15, 0.24);
    playTone(1046.50, 'sine', 0.45, 0.36);
  }

  // --- TEXT TO SPEECH (FRENCH) ---
  let cachedVoices = [];
  if ('speechSynthesis' in window) {
    cachedVoices = window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      cachedVoices = window.speechSynthesis.getVoices();
    };
  }

  function speakFrenchWithCallback(text, rate = null, onDone = null) {
    if (!('speechSynthesis' in window)) {
      showToast('Trình duyệt không hỗ trợ Web Speech API.');
      if (onDone) onDone();
      return;
    }
    window.speechSynthesis.cancel();

    // Trigger visualizer wave animation if on listening tab
    const waves = document.getElementById('audioWaves');
    if (waves) {
      waves.classList.add('playing');
      setTimeout(() => waves.classList.remove('playing'), 1500);
    }

    const cleanText = text.replace(/\(.*?\)/g, '').split('/')[0].trim();
    const effectiveRate = rate || state.ttsSpeed || 1.0;
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'fr-FR';
    utterance.rate = effectiveRate;

    const voices = cachedVoices.length ? cachedVoices : window.speechSynthesis.getVoices();
    const frVoice = voices.find(v => v.lang.startsWith('fr') && !v.name.includes('Google'));
    if (frVoice) {
      utterance.voice = frVoice;
    } else {
      const anyFrVoice = voices.find(v => v.lang.startsWith('fr'));
      if (anyFrVoice) utterance.voice = anyFrVoice;
    }

    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      clearTimeout(fallbackTimer);
      if (onDone) onDone();
    };

    const estimatedMs = Math.max(1600, Math.round((cleanText.length * 145) / effectiveRate) + 1100);
    const fallbackTimer = setTimeout(finishOnce, estimatedMs);

    utterance.onend = finishOnce;
    utterance.onerror = finishOnce;

    window.speechSynthesis.speak(utterance);
  }

  function speakFrench(text, rate = null) {
    speakFrenchWithCallback(text, rate, null);
  }

  // --- TOAST NOTIFICATIONS ---
  function showToast(message, icon = 'ℹ️') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3000);
  }

  // --- FILTERED VOCABULARY HELPER ---
  function getFilteredVocab() {
    if (state.currentTopic === 'all') {
      return [...allVocab];
    }
    if (state.currentTopic === 'new') {
      const onlyNew = allVocab.filter(w => w.is_new);
      return onlyNew.length > 0 ? onlyNew : [...allVocab];
    }
    const catId = parseInt(state.currentTopic, 10);
    return allVocab.filter(w => w.category_id === catId);
  }

  // --- LEITNER BOX UPDATES ---
  function updateLeitner(wordId, isCorrect) {
    const curLevel = state.progress.leitner[wordId] || 1;
    let nextLevel = curLevel;
    if (isCorrect) {
      nextLevel = Math.min(4, curLevel + 1);
    } else {
      nextLevel = 1; // Drop back to Box 1
    }
    state.progress.leitner[wordId] = nextLevel;
    saveProgress();
  }

  function getLeitnerCounts() {
    let b1 = 0, b2 = 0, b3 = 0, b4 = 0;
    allVocab.forEach(w => {
      const box = state.progress.leitner[w.id] || 1;
      if (box === 1) b1++;
      else if (box === 2) b2++;
      else if (box === 3) b3++;
      else if (box === 4) b4++;
    });
    return { b1, b2, b3, b4 };
  }

  let currentGameSubView = 'listening';

  function switchGameSubView(gameName) {
    currentGameSubView = gameName;
    document.querySelectorAll('.game-pill-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.game === gameName);
    });
    document.querySelectorAll('.game-subview').forEach(sub => {
      sub.classList.add('hidden');
    });
    const activeSub = document.getElementById(`subGame${gameName.charAt(0).toUpperCase() + gameName.slice(1)}`);
    if (activeSub) activeSub.classList.remove('hidden');

    if (gameName === 'listening') initListening();
    else if (gameName === 'sprint') initSprint();
    else if (gameName === 'scramble') initScramble();
    else if (gameName === 'matching') initMatchingGame();
  }

  // --- NAVIGATION CONTROLLER ---
  function switchTab(tabId) {
    if (state.currentTab === 'speaking' && tabId !== 'speaking') {
      stopSpeakingActivity();
    }
    state.currentTab = tabId;

    // Ribbon tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabId);
    });

    // View sections
    document.querySelectorAll('.tab-content').forEach(view => {
      view.classList.remove('active');
    });

    const activeView = document.getElementById(`view${tabId.charAt(0).toUpperCase() + tabId.slice(1)}`);
    if (activeView) activeView.classList.add('active');

    // Tab Specific inits
    if (tabId === 'dashboard') renderDashboard();
    else if (tabId === 'flashcards') initFlashcards();
    else if (tabId === 'quiz') initQuizSetup();
    else if (tabId === 'listening') initListening();
    else if (tabId === 'typing') initTyping();
    else if (tabId === 'speaking') initSpeaking();
    else if (tabId === 'sprint') initSprint();
    else if (tabId === 'scramble') initScramble();
    else if (tabId === 'matching') initMatchingGame();
    else if (tabId === 'games') switchGameSubView(currentGameSubView);
    else if (tabId === 'explorer') renderExplorer();

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- THEME & AUDIO TOGGLES ---
  function syncMetaThemeColor() {
    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? '#0a0e17' : '#ffffff');
    }
  }

  function initThemeAndAudio() {
    document.documentElement.setAttribute('data-theme', state.theme);
    syncMetaThemeColor();
    const themeIcon = document.getElementById('themeIcon');
    if (themeIcon) themeIcon.textContent = state.theme === 'dark' ? '🌙' : '☀️';

    document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      syncMetaThemeColor();
      localStorage.setItem(THEME_KEY, state.theme);
      if (themeIcon) themeIcon.textContent = state.theme === 'dark' ? '🌙' : '☀️';
      showToast(state.theme === 'dark' ? 'Đã bật chế độ Tối' : 'Đã bật chế độ Sáng', '🎨');
    });

    const audioToggleBtn = document.getElementById('audioToggleBtn');
    const audioIcon = document.getElementById('audioIcon');
    audioToggleBtn?.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      if (audioIcon) audioIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
      showToast(state.soundEnabled ? 'Âm thanh đã bật' : 'Âm thanh đã tắt', state.soundEnabled ? '🔊' : '🔇');
    });

    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.ttsSpeed = parseFloat(btn.dataset.speed);
        showToast(`Tốc độ phát âm: ${state.ttsSpeed}x`, '⚡');
      });
    });
  }

  // --- TOPIC SELECTOR ---
  function initTopicSelector() {
    const select = document.getElementById('topicSelect');
    if (!select) return;

    const newCount = allVocab.filter(w => w.is_new).length;
    select.innerHTML = `<option value="all">Tất cả ${categories.length} chủ đề (${allVocab.length} từ)</option>`;
    if (newCount > 0) {
      const newOpt = document.createElement('option');
      newOpt.value = 'new';
      newOpt.textContent = `✨ Mới bổ sung (${newCount} từ)`;
      select.appendChild(newOpt);
    }
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = `${cat.id}. ${cat.title} (${cat.count} từ)`;
      select.appendChild(opt);
    });

    select.addEventListener('change', (e) => {
      state.currentTopic = e.target.value;
      updateSummaryBadges();
      if (state.currentTab === 'flashcards') initFlashcards();
      if (state.currentTab === 'listening') initListening();
      if (state.currentTab === 'typing') initTyping();
      if (state.currentTab === 'speaking') {
        state.speaking.sourceMode = 'topic';
        initSpeaking();
      }
      if (state.currentTab === 'scramble') initScramble();
      if (state.currentTab === 'matching') initMatchingGame();
      if (state.currentTab === 'games') switchGameSubView(currentGameSubView);
      if (state.currentTab === 'explorer') renderExplorer();
      if (state.currentTab === 'dashboard') renderDashboard();
    });
  }

  function updateSummaryBadges() {
    const list = getFilteredVocab();
    const totalWords = list.length;
    const masteredCount = list.filter(w => state.progress.mastered.includes(w.id)).length;
    const learningCount = list.filter(w => state.progress.learning.includes(w.id)).length;
    const starredCount = list.filter(w => state.progress.starred.includes(w.id)).length;

    const summaryWordCountEl = document.getElementById('summaryWordCount');
    if (summaryWordCountEl) summaryWordCountEl.textContent = totalWords;
    const summaryMasteredCountEl = document.getElementById('summaryMasteredCount');
    if (summaryMasteredCountEl) summaryMasteredCountEl.textContent = masteredCount;
    const summaryLearningCountEl = document.getElementById('summaryLearningCount');
    if (summaryLearningCountEl) summaryLearningCountEl.textContent = learningCount;
    const summaryStarredCountEl = document.getElementById('summaryStarredCount');
    if (summaryStarredCountEl) summaryStarredCountEl.textContent = starredCount;
  }

  // ==========================================================================
  // 1. DASHBOARD VIEW
  // ==========================================================================
  function renderDashboard() {
    const total = allVocab.length;
    const mastered = state.progress.mastered.length;
    const learning = state.progress.learning.length;
    const starred = state.progress.starred.length;

    document.getElementById('statTotalWords').textContent = total;
    document.getElementById('statMasteredWords').textContent = mastered;
    document.getElementById('statLearningWords').textContent = learning;
    document.getElementById('statStarredWords').textContent = starred;

    // Progress Ring
    const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
    const overallPercent = document.getElementById('overallPercent');
    if (overallPercent) overallPercent.textContent = `${percent}%`;

    const circle = document.getElementById('overallProgressRing');
    if (circle) {
      const radius = circle.r.baseVal.value;
      const circumference = 2 * Math.PI * radius;
      const offset = circumference - (percent / 100) * circumference;
      circle.style.strokeDashoffset = offset;
    }

    // Leitner Box Counts
    const leitner = getLeitnerCounts();
    document.getElementById('leitnerBox1Count').textContent = leitner.b1;
    document.getElementById('leitnerBox2Count').textContent = leitner.b2;
    document.getElementById('leitnerBox3Count').textContent = leitner.b3;
    document.getElementById('leitnerBox4Count').textContent = leitner.b4;

    // Categories Progress Grid
    const grid = document.getElementById('topicsProgressGrid');
    if (grid) {
      grid.innerHTML = '';
      categories.forEach(cat => {
        const catWords = allVocab.filter(w => w.category_id === cat.id);
        const catMastered = catWords.filter(w => state.progress.mastered.includes(w.id)).length;
        const catPercent = catWords.length > 0 ? Math.round((catMastered / catWords.length) * 100) : 0;

        const card = document.createElement('div');
        card.className = 'topic-item-card';
        card.innerHTML = `
          <div class="topic-item-top">
            <span class="topic-item-title">${cat.id}. ${cat.title}</span>
            <span class="topic-item-count">${catWords.length} từ</span>
          </div>
          <div class="topic-progress-bar-bg">
            <div class="topic-progress-bar-fill" style="width: ${catPercent}%"></div>
          </div>
          <div class="topic-item-footer">
            <span>Đã thuộc: ${catMastered}/${catWords.length}</span>
            <strong>${catPercent}%</strong>
          </div>
        `;

        card.addEventListener('click', () => {
          state.currentTopic = String(cat.id);
          const topicSelect = document.getElementById('topicSelect');
          if (topicSelect) topicSelect.value = String(cat.id);
          updateSummaryBadges();
          switchTab('flashcards');
        });

        grid.appendChild(card);
      });
    }
  }

  function initDashboardQuickButtons() {
    document.getElementById('btnHeroFlashcards')?.addEventListener('click', () => switchTab('flashcards'));
    document.getElementById('btnHeroListening')?.addEventListener('click', () => switchTab('listening'));
    document.getElementById('btnHeroSprint')?.addEventListener('click', () => switchTab('sprint'));
    document.getElementById('btnHeroTyping')?.addEventListener('click', () => switchTab('typing'));

    // Export Data
    document.getElementById('btnExportData')?.addEventListener('click', () => {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state.progress, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', 'french_b2_progress_backup.json');
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast('Đã xuất file sao lưu tiến độ thành công!', '📤');
    });

    // Import Data
    const importInput = document.getElementById('importFileInput');
    importInput?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const imported = JSON.parse(event.target.result);
          if (imported.mastered || imported.learning) {
            state.progress = imported;
            saveProgress();
            renderDashboard();
            showToast('Đã khôi phục dữ liệu tiến độ thành công!', '📥');
          } else {
            showToast('File dữ liệu không đúng định dạng.', '⚠️');
          }
        } catch (err) {
          showToast('Lỗi khi đọc file sao lưu.', '❌');
        }
      };
      reader.readAsText(file);
    });

    // Reset Data
    document.getElementById('btnResetData')?.addEventListener('click', () => {
      if (confirm('Bạn có chắc chắn muốn đặt lại toàn bộ tiến độ học tập? Dữ liệu đã thuộc, XP và sao sẽ bị xóa!')) {
        state.progress = {
          xp: 0,
          level: 1,
          streak: 1,
          lastActiveDate: new Date().toISOString().slice(0, 10),
          mastered: [],
          learning: [],
          starred: [],
          leitner: {},
          sprintHighScore: 0,
          quizStats: { totalTaken: 0, totalCorrect: 0, totalQuestions: 0 }
        };
        saveProgress();
        renderDashboard();
        showToast('Đã đặt lại tiến độ về ban đầu.', '🔄');
      }
    });
  }

  // ==========================================================================
  // 2. FLASHCARDS 3D CONTROLLER
  // ==========================================================================
  function initFlashcards() {
    const list = getFilteredVocab();
    state.fc.items = list.length > 0 ? list : [...allVocab];
    state.fc.currentIndex = 0;
    state.fc.isFlipped = false;
    stopAutoPlay();
    renderFlashcard();
  }

  function renderFlashcard() {
    const items = state.fc.items;
    if (items.length === 0) return;

    const current = items[state.fc.currentIndex];
    const cardEl = document.getElementById('flashcardElement');

    state.fc.isFlipped = false;
    cardEl.classList.remove('is-flipped');

    document.getElementById('fcCounter').textContent = `${state.fc.currentIndex + 1} / ${items.length}`;
    document.getElementById('fcCategoryBadge').textContent = `${current.category_id}. ${current.subcategory || current.category_name}`;

    const isStarred = state.progress.starred.includes(current.id);
    const starBtn = document.getElementById('fcStarBtn');
    const starIcon = document.getElementById('fcStarIcon');
    if (starIcon) starIcon.textContent = isStarred ? '★' : '☆';
    if (starBtn) starBtn.classList.toggle('active', isStarred);

    const isFrToVi = state.fc.direction === 'fr-vi';
    const frontWord = document.getElementById('fcFrontWord');
    const frontSub = document.getElementById('fcFrontSub');
    const frontTag = document.getElementById('fcFrontTag');

    const backMeaning = document.getElementById('fcBackMeaning');
    const backOriginal = document.getElementById('fcBackOriginal');
    const backTag = document.getElementById('fcBackTag');
    const backNotes = document.getElementById('fcBackNotes');

    if (isFrToVi) {
      frontTag.textContent = 'FRANÇAIS';
      frontWord.textContent = current.french;
      frontSub.textContent = `${current.pos_label || 'Từ vựng'} • ${current.subcategory}`;

      backTag.textContent = 'TIẾNG VIỆT';
      backMeaning.textContent = current.vietnamese;
      backOriginal.textContent = current.french;
      backNotes.textContent = current.hint ? `Ghi chú: ${current.hint}` : '';
    } else {
      frontTag.textContent = 'TIẾNG VIỆT';
      frontWord.textContent = current.vietnamese;
      frontSub.textContent = `Nghĩa tiếng Việt • ${current.subcategory}`;

      backTag.textContent = 'FRANÇAIS';
      backMeaning.textContent = current.french;
      backOriginal.textContent = current.vietnamese;
      backNotes.textContent = current.pos_label || '';
    }
  }

  function flipFlashcard() {
    const cardEl = document.getElementById('flashcardElement');
    state.fc.isFlipped = !state.fc.isFlipped;
    cardEl.classList.toggle('is-flipped', state.fc.isFlipped);
    playFlipSound();

    const current = state.fc.items[state.fc.currentIndex];
    if (state.fc.isFlipped && state.fc.direction === 'vi-fr' && current) {
      speakFrench(current.speech_text || current.french);
    }
  }

  function nextFlashcard() {
    if (state.fc.items.length === 0) return;
    state.fc.currentIndex = (state.fc.currentIndex + 1) % state.fc.items.length;
    renderFlashcard();
  }

  function prevFlashcard() {
    if (state.fc.items.length === 0) return;
    state.fc.currentIndex = (state.fc.currentIndex - 1 + state.fc.items.length) % state.fc.items.length;
    renderFlashcard();
  }

  function rateFlashcard(type) {
    const current = state.fc.items[state.fc.currentIndex];
    if (!current) return;

    state.progress.mastered = state.progress.mastered.filter(id => id !== current.id);
    state.progress.learning = state.progress.learning.filter(id => id !== current.id);

    if (type === 'easy') {
      state.progress.mastered.push(current.id);
      updateLeitner(current.id, true);
      addXp(5);
      playSuccessSound();
      showToast(`Đã thuộc: "${current.french}" (+5 XP)`, '✅');
    } else if (type === 'medium') {
      state.progress.learning.push(current.id);
      addXp(2);
      playTone(440, 'sine', 0.1, 0);
      showToast(`Đang nhớ: "${current.french}" (+2 XP)`, '🤔');
    } else if (type === 'hard') {
      state.progress.learning.push(current.id);
      updateLeitner(current.id, false);
      playWrongSound();
      showToast(`Cần ôn lại: "${current.french}"`, '❌');
    }

    saveProgress();
    nextFlashcard();
  }

  function toggleStarCurrentFlashcard() {
    const current = state.fc.items[state.fc.currentIndex];
    if (!current) return;

    const idx = state.progress.starred.indexOf(current.id);
    if (idx >= 0) {
      state.progress.starred.splice(idx, 1);
      showToast('Đã bỏ gắn sao', '☆');
    } else {
      state.progress.starred.push(current.id);
      showToast('Đã gắn sao yêu thích ⭐', '★');
    }
    saveProgress();

    const isStarred = state.progress.starred.includes(current.id);
    document.getElementById('fcStarIcon').textContent = isStarred ? '★' : '☆';
    document.getElementById('fcStarBtn').classList.toggle('active', isStarred);
  }

  function shuffleFlashcards() {
    state.fc.items.sort(() => Math.random() - 0.5);
    state.fc.currentIndex = 0;
    renderFlashcard();
    showToast('Đã xáo trộn thứ tự từ vựng!', '🔀');
  }

  function toggleAutoPlay() {
    if (state.fc.isAutoPlaying) {
      stopAutoPlay();
      showToast('Đã dừng tự động chạy.', '⏸️');
    } else {
      startAutoPlay();
      showToast('Bắt đầu tự động chuyển thẻ (mỗi 3 giây).', '▶️');
    }
  }

  function startAutoPlay() {
    state.fc.isAutoPlaying = true;
    const btn = document.getElementById('fcAutoPlayBtn');
    if (btn) {
      btn.textContent = '⏸️ Dừng chạy';
      btn.classList.add('active');
    }
    state.fc.autoPlayTimer = setInterval(() => {
      if (!state.fc.isFlipped) flipFlashcard();
      else nextFlashcard();
    }, 2800);
  }

  function stopAutoPlay() {
    state.fc.isAutoPlaying = false;
    if (state.fc.autoPlayTimer) {
      clearInterval(state.fc.autoPlayTimer);
      state.fc.autoPlayTimer = null;
    }
    const btn = document.getElementById('fcAutoPlayBtn');
    if (btn) {
      btn.textContent = '▶️ Tự động chạy';
      btn.classList.remove('active');
    }
  }

  function initFlashcardEvents() {
    const fcScene = document.getElementById('fcScene');
    let touchStartX = 0;
    let touchStartY = 0;
    let didSwipeCard = false;

    fcScene?.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        didSwipeCard = false;
      }
    }, { passive: true });

    fcScene?.addEventListener('touchend', (e) => {
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        didSwipeCard = true;
        if (dx < 0) nextFlashcard();
        else prevFlashcard();
      }
    }, { passive: true });

    fcScene?.addEventListener('click', () => {
      if (didSwipeCard) {
        didSwipeCard = false;
        return;
      }
      flipFlashcard();
    });
    document.getElementById('fcNextBtn')?.addEventListener('click', nextFlashcard);
    document.getElementById('fcPrevBtn')?.addEventListener('click', prevFlashcard);

    document.getElementById('fcRateHard')?.addEventListener('click', () => rateFlashcard('hard'));
    document.getElementById('fcRateMed')?.addEventListener('click', () => rateFlashcard('medium'));
    document.getElementById('fcRateEasy')?.addEventListener('click', () => rateFlashcard('easy'));

    document.getElementById('fcStarBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleStarCurrentFlashcard();
    });

    document.getElementById('fcShuffleBtn')?.addEventListener('click', shuffleFlashcards);
    document.getElementById('fcAutoPlayBtn')?.addEventListener('click', toggleAutoPlay);

    document.getElementById('fcSpeakFrontBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const current = state.fc.items[state.fc.currentIndex];
      if (current) speakFrench(current.speech_text || current.french);
    });

    document.getElementById('fcSpeakBackBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const current = state.fc.items[state.fc.currentIndex];
      if (current) speakFrench(current.speech_text || current.french);
    });

    document.getElementById('fcFlipDirBtn')?.addEventListener('click', () => {
      state.fc.direction = state.fc.direction === 'fr-vi' ? 'vi-fr' : 'fr-vi';
      const label = document.getElementById('fcFlipDirLabel');
      if (label) label.textContent = state.fc.direction === 'fr-vi' ? 'FR ➔ VI' : 'VI ➔ FR';
      renderFlashcard();
      showToast(`Chiều lật: ${state.fc.direction === 'fr-vi' ? 'Pháp ➔ Việt' : 'Việt ➔ Pháp'}`, '🔄');
    });

    window.addEventListener('keydown', (e) => {
      if (state.currentTab !== 'flashcards') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        flipFlashcard();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        nextFlashcard();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        prevFlashcard();
      } else if (e.key === '1') rateFlashcard('hard');
      else if (e.key === '2') rateFlashcard('medium');
      else if (e.key === '3') rateFlashcard('easy');
      else if (e.key.toLowerCase() === 's') {
        const current = state.fc.items[state.fc.currentIndex];
        if (current) speakFrench(current.speech_text || current.french);
      }
    });
  }

  // ==========================================================================
  // 3. QUIZ CONTROLLER
  // ==========================================================================
  function initQuizSetup() {
    document.getElementById('quizSetupCard').classList.remove('hidden');
    document.getElementById('quizArena').classList.add('hidden');
    document.getElementById('quizResultsCard').classList.add('hidden');
  }

  function startQuiz(customItems = null) {
    const mode = document.getElementById('quizModeSelect').value;
    const countVal = document.getElementById('quizCountSelect').value;
    const timerVal = parseInt(document.getElementById('quizTimerSelect').value, 10);

    let pool = customItems || getFilteredVocab();
    if (pool.length < 4) pool = [...allVocab];

    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const count = countVal === 'all' ? shuffled.length : Math.min(parseInt(countVal, 10), shuffled.length);

    state.quiz = {
      items: shuffled.slice(0, count),
      currentIndex: 0,
      mode: mode,
      timeLimit: timerVal,
      timerInterval: null,
      timeLeft: timerVal,
      score: 0,
      streak: 0,
      wrongAnswers: [],
      hasAnswered: false
    };

    document.getElementById('quizSetupCard').classList.add('hidden');
    document.getElementById('quizResultsCard').classList.add('hidden');
    document.getElementById('quizArena').classList.remove('hidden');

    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const q = state.quiz;
    if (q.currentIndex >= q.items.length) {
      finishQuiz();
      return;
    }

    q.hasAnswered = false;
    clearInterval(q.timerInterval);

    const currentWord = q.items[q.currentIndex];
    const totalQ = q.items.length;

    document.getElementById('quizCurrentQNum').textContent = `Câu ${q.currentIndex + 1} / ${totalQ}`;
    const percent = Math.round(((q.currentIndex) / totalQ) * 100);
    document.getElementById('quizProgressBarFill').style.width = `${percent}%`;

    document.getElementById('quizStreakVal').textContent = q.streak;
    document.getElementById('questionCategoryTag').textContent = `${currentWord.category_id}. ${currentWord.subcategory}`;

    const isFrToVi = q.mode === 'fr-to-vi';
    const promptEl = document.getElementById('quizQuestionPrompt');
    const hintEl = document.getElementById('quizQuestionHint');

    if (isFrToVi) {
      promptEl.textContent = currentWord.french;
      hintEl.textContent = currentWord.pos_label ? `Loại từ: ${currentWord.pos_label}` : '';
      speakFrench(currentWord.speech_text || currentWord.french);
    } else {
      promptEl.textContent = currentWord.vietnamese;
      hintEl.textContent = `Chọn từ tiếng Pháp tương ứng (${currentWord.subcategory})`;
    }

    const distractors = allVocab
      .filter(w => w.id !== currentWord.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const options = [currentWord, ...distractors].sort(() => Math.random() - 0.5);
    const answersGrid = document.getElementById('quizAnswersGrid');
    answersGrid.innerHTML = '';

    const letters = ['A', 'B', 'C', 'D'];
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'answer-option-btn';
      const text = isFrToVi ? opt.vietnamese : opt.french;
      btn.innerHTML = `
        <span class="ans-letter">${letters[idx]}</span>
        <span class="ans-text">${text}</span>
      `;

      btn.addEventListener('click', () => handleQuizAnswer(opt.id === currentWord.id, btn, currentWord, options));
      answersGrid.appendChild(btn);
    });

    document.getElementById('quizFeedbackBar').classList.add('hidden');

    const timerPill = document.getElementById('quizTimerPill');
    if (q.timeLimit > 0) {
      timerPill.style.display = 'inline-flex';
      q.timeLeft = q.timeLimit;
      document.getElementById('quizTimeRemaining').textContent = `${q.timeLeft}s`;

      q.timerInterval = setInterval(() => {
        q.timeLeft--;
        document.getElementById('quizTimeRemaining').textContent = `${q.timeLeft}s`;
        if (q.timeLeft <= 0) {
          clearInterval(q.timerInterval);
          handleQuizTimeout(currentWord, options);
        }
      }, 1000);
    } else {
      timerPill.style.display = 'none';
    }
  }

  function handleQuizAnswer(isCorrect, selectedBtn, correctWord, allOptions) {
    const q = state.quiz;
    if (q.hasAnswered) return;
    q.hasAnswered = true;
    clearInterval(q.timerInterval);

    const buttons = document.querySelectorAll('#quizAnswersGrid .answer-option-btn');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      if (allOptions[idx].id === correctWord.id) btn.classList.add('correct');
    });

    const feedbackBar = document.getElementById('quizFeedbackBar');
    const feedbackText = document.getElementById('quizFeedbackText');
    feedbackBar.classList.remove('hidden');

    if (isCorrect) {
      selectedBtn.classList.add('correct');
      q.score++;
      q.streak++;
      addXp(10);
      updateLeitner(correctWord.id, true);
      playSuccessSound();
      feedbackText.innerHTML = `🎉 <span style="color:var(--success)">Chính xác! (+10 XP, Streak: ${q.streak})</span>`;

      if (!state.progress.mastered.includes(correctWord.id)) {
        state.progress.mastered.push(correctWord.id);
        state.progress.learning = state.progress.learning.filter(id => id !== correctWord.id);
        saveProgress();
      }
    } else {
      selectedBtn.classList.add('wrong');
      q.streak = 0;
      updateLeitner(correctWord.id, false);
      playWrongSound();
      feedbackText.innerHTML = `❌ <span style="color:var(--danger)">Chưa đúng! Đáp án đúng: <strong>${q.mode === 'fr-to-vi' ? correctWord.vietnamese : correctWord.french}</strong></span>`;

      q.wrongAnswers.push(correctWord);
      if (!state.progress.learning.includes(correctWord.id)) {
        state.progress.learning.push(correctWord.id);
        state.progress.mastered = state.progress.mastered.filter(id => id !== correctWord.id);
        saveProgress();
      }
    }

    document.getElementById('quizStreakVal').textContent = q.streak;
  }

  function handleQuizTimeout(correctWord, allOptions) {
    const q = state.quiz;
    if (q.hasAnswered) return;
    q.hasAnswered = true;

    const buttons = document.querySelectorAll('#quizAnswersGrid .answer-option-btn');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      if (allOptions[idx].id === correctWord.id) btn.classList.add('correct');
    });

    q.streak = 0;
    q.wrongAnswers.push(correctWord);
    updateLeitner(correctWord.id, false);
    playWrongSound();

    const feedbackBar = document.getElementById('quizFeedbackBar');
    const feedbackText = document.getElementById('quizFeedbackText');
    feedbackBar.classList.remove('hidden');
    feedbackText.innerHTML = `⏰ <span style="color:var(--warning)">Hết thời gian! Đáp án đúng: <strong>${q.mode === 'fr-to-vi' ? correctWord.vietnamese : correctWord.french}</strong></span>`;
    document.getElementById('quizStreakVal').textContent = q.streak;
  }

  function finishQuiz() {
    clearInterval(state.quiz.timerInterval);
    document.getElementById('quizArena').classList.add('hidden');
    document.getElementById('quizResultsCard').classList.remove('hidden');

    const total = state.quiz.items.length;
    const score = state.quiz.score;
    const percent = Math.round((score / total) * 100);

    state.progress.quizStats.totalTaken++;
    state.progress.quizStats.totalCorrect += score;
    state.progress.quizStats.totalQuestions += total;
    saveProgress();

    document.getElementById('resultsScore').textContent = score;
    document.getElementById('resultsTotal').textContent = total;
    document.getElementById('resultsPercent').textContent = `${percent}%`;

    const trophy = document.getElementById('resultsTrophy');
    const comment = document.getElementById('resultsComment');

    if (percent >= 90) {
      if (trophy) trophy.textContent = '🏆';
      if (comment) comment.textContent = 'Tuyệt đỉnh! Trí nhớ từ vựng tiếng Pháp của bạn ở trình độ B2 cực kỳ vững chắc!';
      playFanfare();
    } else if (percent >= 70) {
      if (trophy) trophy.textContent = '🌟';
      if (comment) comment.textContent = 'Rất tốt! Bạn đã nắm vững đa số từ vựng trọng tâm.';
      playSuccessSound();
    } else if (percent >= 50) {
      if (trophy) trophy.textContent = '👍';
      if (comment) comment.textContent = 'Khá ổn! Hãy tiếp tục ôn luyện các từ chưa thuộc để nâng cao phản xạ nhé.';
    } else {
      if (trophy) trophy.textContent = '💪';
      if (comment) comment.textContent = 'Đừng nản lòng! Ôn luyện lại với Flashcard rồi thử sức lại lần nữa nhé!';
    }

    const wrongContainer = document.getElementById('wrongAnswersContainer');
    const wrongList = document.getElementById('wrongAnswersList');
    const btnReviewWrong = document.getElementById('btnReviewWrongQuiz');
    const wrongBadge = document.getElementById('wrongCountBadge');

    if (state.quiz.wrongAnswers.length > 0) {
      wrongContainer.classList.remove('hidden');
      btnReviewWrong.classList.remove('hidden');
      wrongBadge.textContent = state.quiz.wrongAnswers.length;

      wrongList.innerHTML = '';
      state.quiz.wrongAnswers.forEach(w => {
        const item = document.createElement('div');
        item.className = 'wrong-item';
        item.innerHTML = `
          <span class="wrong-fr">${w.french}</span>
          <span class="wrong-vi">${w.vietnamese}</span>
        `;
        wrongList.appendChild(item);
      });
    } else {
      wrongContainer.classList.add('hidden');
      btnReviewWrong.classList.add('hidden');
    }
  }

  function initQuizEvents() {
    document.getElementById('btnStartQuiz')?.addEventListener('click', () => startQuiz());
    document.getElementById('btnQuizNext')?.addEventListener('click', () => {
      state.quiz.currentIndex++;
      renderQuizQuestion();
    });

    document.getElementById('quizQuestionSpeakBtn')?.addEventListener('click', () => {
      const current = state.quiz.items[state.quiz.currentIndex];
      if (current) speakFrench(current.speech_text || current.french);
    });

    document.getElementById('btnRetryQuiz')?.addEventListener('click', () => startQuiz());
    document.getElementById('btnBackToQuizSetup')?.addEventListener('click', initQuizSetup);

    document.getElementById('btnReviewWrongQuiz')?.addEventListener('click', () => {
      if (state.quiz.wrongAnswers.length > 0) {
        startQuiz([...state.quiz.wrongAnswers]);
        showToast(`Bắt đầu làm bài thi cho ${state.quiz.wrongAnswers.length} câu đã trả lời sai!`, '🎯');
      }
    });
  }

  // ==========================================================================
  // 4. LISTENING / COMPREHENSION MODE CONTROLLER (MỚI)
  // ==========================================================================
  function initListening() {
    const pool = getFilteredVocab();
    state.listening.items = pool.sort(() => Math.random() - 0.5);
    state.listening.currentIndex = 0;
    state.listening.streak = 0;
    renderListeningQuestion();
  }

  function renderListeningQuestion() {
    const lis = state.listening;
    if (lis.currentIndex >= lis.items.length) {
      showToast('Chúc mừng! Bạn đã hoàn thành toàn bộ bài nghe trong chủ đề này!', '🎉');
      lis.currentIndex = 0;
    }

    lis.hasAnswered = false;
    const currentWord = lis.items[lis.currentIndex];
    const total = lis.items.length;

    document.getElementById('listenCounter').textContent = `Câu ${lis.currentIndex + 1} / ${total}`;
    document.getElementById('listenStreakVal').textContent = lis.streak;
    document.getElementById('listenFeedbackBar').classList.add('hidden');

    // Auto play sound initially
    speakFrench(currentWord.speech_text || currentWord.french);

    // Pick 3 distractors
    const distractors = allVocab
      .filter(w => w.id !== currentWord.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const options = [currentWord, ...distractors].sort(() => Math.random() - 0.5);
    const grid = document.getElementById('listenAnswersGrid');
    grid.innerHTML = '';

    const letters = ['A', 'B', 'C', 'D'];
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'answer-option-btn';
      btn.innerHTML = `
        <span class="ans-letter">${letters[idx]}</span>
        <span class="ans-text">${opt.vietnamese}</span>
      `;

      btn.addEventListener('click', () => handleListeningAnswer(opt.id === currentWord.id, btn, currentWord, options));
      grid.appendChild(btn);
    });
  }

  function handleListeningAnswer(isCorrect, selectedBtn, correctWord, allOptions) {
    const lis = state.listening;
    if (lis.hasAnswered) return;
    lis.hasAnswered = true;

    const buttons = document.querySelectorAll('#listenAnswersGrid .answer-option-btn');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      if (allOptions[idx].id === correctWord.id) btn.classList.add('correct');
    });

    const feedbackBar = document.getElementById('listenFeedbackBar');
    const feedbackText = document.getElementById('listenFeedbackText');
    feedbackBar.classList.remove('hidden');

    if (isCorrect) {
      selectedBtn.classList.add('correct');
      lis.streak++;
      addXp(12);
      updateLeitner(correctWord.id, true);
      playSuccessSound();
      feedbackText.innerHTML = `🎉 <span style="color:var(--success)">Nghe chuẩn xác! Từ: <strong>${correctWord.french}</strong> (+12 XP)</span>`;
    } else {
      selectedBtn.classList.add('wrong');
      lis.streak = 0;
      updateLeitner(correctWord.id, false);
      playWrongSound();
      feedbackText.innerHTML = `❌ <span style="color:var(--danger)">Chưa đúng! Từ vừa đọc là: <strong>${correctWord.french}</strong> (${correctWord.vietnamese})</span>`;
    }

    document.getElementById('listenStreakVal').textContent = lis.streak;
  }

  function initListeningEvents() {
    document.getElementById('listenPlayBtn')?.addEventListener('click', () => {
      const current = state.listening.items[state.listening.currentIndex];
      if (current) speakFrench(current.speech_text || current.french, 1.0);
    });

    document.getElementById('listenPlaySlowBtn')?.addEventListener('click', () => {
      const current = state.listening.items[state.listening.currentIndex];
      if (current) speakFrench(current.speech_text || current.french, 0.6);
    });

    document.getElementById('btnListenNext')?.addEventListener('click', () => {
      state.listening.currentIndex++;
      renderListeningQuestion();
    });
  }

  // ==========================================================================
  // 5. PRO TYPING & DICTÉE CONTROLLER (BÀN PHÍM TỐC ĐỘ CAO)
  // ==========================================================================
  function initTyping() {
    const list = getFilteredVocab();
    state.typing.items = list.length > 0 ? [...list] : [...allVocab];
    state.typing.currentIndex = 0;
    state.typing.correctCount = 0;
    state.typing.retryCount = 0;
    state.typing.revealedCount = 0;
    state.typing.mistakeQueue = [];
    state.typing.meaningVisible = (state.typing.mode !== 'dictee');
    renderTypingQuestion();
  }

  function renderTypingQuestion() {
    const t = state.typing;
    const items = t.items;
    if (items.length === 0) return;

    t.hasAnswered = false;
    t.isRevealed = false;
    t.revealedLettersCount = 0;

    const current = items[t.currentIndex];
    const total = items.length;

    // Counters
    document.getElementById('typingCounter').textContent = `Từ ${t.currentIndex + 1} / ${total}`;
    document.getElementById('typingCorrectCount').textContent = t.correctCount;
    document.getElementById('typingRetryCount').textContent = t.retryCount;

    const qBadge = document.getElementById('typingQueueBadge');
    if (qBadge) {
      if (t.mistakeQueue.length > 0) {
        qBadge.classList.remove('hidden');
        document.getElementById('typingQueueCount').textContent = t.mistakeQueue.length;
      } else {
        qBadge.classList.add('hidden');
      }
    }

    // Category & Tags
    document.getElementById('typingCategory').textContent = `${current.category_id}. ${current.subcategory}`;
    document.getElementById('typingPos').textContent = current.pos_label || 'Từ vựng';

    // Meaning Display (with Dictée Blind Mode Support)
    const meaningEl = document.getElementById('typingMeaning');
    const blurMask = document.getElementById('dicteeBlurMask');
    meaningEl.textContent = current.vietnamese;

    if (t.mode === 'dictee' && !t.meaningVisible) {
      meaningEl.classList.add('is-blurred');
      blurMask?.classList.remove('hidden');
      const lbl1 = document.getElementById('toggleMeaningBtnLabel');
      if (lbl1) lbl1.textContent = '👁️ Hiện nghĩa [Ctrl+M]';
    } else {
      meaningEl.classList.remove('is-blurred');
      blurMask?.classList.add('hidden');
      const lbl2 = document.getElementById('toggleMeaningBtnLabel');
      if (lbl2) lbl2.textContent = '🙈 Ẩn nghĩa [Ctrl+M]';
    }

    // Reset progressive hint letter slots
    renderProgressiveHints();

    // Reset input field & glowing states
    const input = document.getElementById('typingInput');
    if (input) {
      const wasFocused = document.activeElement === input;
      input.value = '';
      input.className = 'zen-input';
      input.disabled = false;
      if (!isTouchDevice() || wasFocused) {
        setTimeout(() => input.focus(), 50);
      }
    }

    // Hide result banner
    const resultBanner = document.getElementById('typingResultBanner');
    if (resultBanner) resultBanner.className = 'zen-result-banner hidden';

    // Auto-play pronunciation if in pure Dictée mode
    if (t.mode === 'dictee') {
      setTimeout(() => {
        speakFrench(current.speech_text || current.french);
      }, 150);
    }
  }

  function getCleanTargetLetters(word) {
    const clean = word.replace(/\(.*?\)/g, '').split('/')[0].trim();
    return clean;
  }

  function renderProgressiveHints() {
    const current = state.typing.items[state.typing.currentIndex];
    if (!current) return;

    const target = getCleanTargetLetters(current.french);
    const container = document.getElementById('hintLettersRow');
    if (!container) return;

    container.innerHTML = '';
    const revealedCount = state.typing.revealedLettersCount;

    for (let i = 0; i < target.length; i++) {
      const char = target[i];
      const slot = document.createElement('div');

      if (char === ' ') {
        slot.className = 'hint-slot-letter space';
        slot.textContent = '';
      } else if (char === "'" || char === '-') {
        slot.className = 'hint-slot-letter revealed';
        slot.textContent = char;
      } else if (i < revealedCount) {
        slot.className = 'hint-slot-letter revealed';
        slot.textContent = char;
      } else {
        slot.className = 'hint-slot-letter';
        slot.textContent = '_';
      }
      container.appendChild(slot);
    }
  }

  function giveProgressiveHint() {
    flashShortcutKey('hkKeyTab');
    const t = state.typing;
    const current = t.items[t.currentIndex];
    if (!current || t.hasAnswered) return;

    const target = getCleanTargetLetters(current.french);
    if (t.revealedLettersCount < target.length) {
      t.revealedLettersCount += 1;
      // Skip space if next is space
      if (target[t.revealedLettersCount - 1] === ' ') {
        t.revealedLettersCount += 1;
      }
      renderProgressiveHints();
      playTone(480, 'sine', 0.08, 0);

      // Pre-fill into input if empty or shorter
      const input = document.getElementById('typingInput');
      if (input && input.value.length < t.revealedLettersCount) {
        input.value = target.slice(0, t.revealedLettersCount);
      }
      input?.focus();
    } else {
      showToast('Đã mở toàn bộ chữ cái gợi ý!', '💡');
    }
  }

  function toggleTypingMeaning() {
    flashShortcutKey('hkKeyMeaning');
    const t = state.typing;
    t.meaningVisible = !t.meaningVisible;

    const meaningEl = document.getElementById('typingMeaning');
    const blurMask = document.getElementById('dicteeBlurMask');

    if (!t.meaningVisible) {
      meaningEl.classList.add('is-blurred');
      blurMask?.classList.remove('hidden');
      const lbl3 = document.getElementById('toggleMeaningBtnLabel');
      if (lbl3) lbl3.textContent = '👁️ Hiện nghĩa [Ctrl+M]';
      showToast('Đã ẩn nghĩa tiếng Việt (Chế độ Dictée)', '🔒');
    } else {
      meaningEl.classList.remove('is-blurred');
      blurMask?.classList.add('hidden');
      const lbl4 = document.getElementById('toggleMeaningBtnLabel');
      if (lbl4) lbl4.textContent = '🙈 Ẩn nghĩa [Ctrl+M]';
      showToast('Đã mở hiển thị nghĩa tiếng Việt', '👁️');
    }

    document.getElementById('typingInput')?.focus();
  }

  function revealTypingAnswer() {
    flashShortcutKey('hkKeyReveal');
    const t = state.typing;
    const current = t.items[t.currentIndex];
    if (!current) return;

    t.isRevealed = true;
    t.hasAnswered = true;
    t.retryCount++;

    // Add to mistake queue so it re-appears later
    if (!t.mistakeQueue.some(w => w.id === current.id)) {
      t.mistakeQueue.push(current);
    }
    updateLeitner(current.id, false);

    // Reveal hints fully
    t.revealedLettersCount = getCleanTargetLetters(current.french).length;
    renderProgressiveHints();

    // Fill input
    const input = document.getElementById('typingInput');
    if (input) {
      input.value = current.french;
      input.className = 'zen-input';
    }

    // Reveal meaning if blurred
    const meaningEl = document.getElementById('typingMeaning');
    const blurMask = document.getElementById('dicteeBlurMask');
    meaningEl?.classList.remove('is-blurred');
    blurMask?.classList.add('hidden');

    const banner = document.getElementById('typingResultBanner');
    const content = document.getElementById('typingBannerContent');
    if (banner) banner.className = 'zen-result-banner revealed';
    if (content) content.innerHTML = isTouchDevice()
      ? `💡 Đáp án: <strong>${current.french}</strong>`
      : `💡 Đáp án: <strong>${current.french}</strong> — Bấm <strong>Enter</strong> để tiếp tục`;
    if (banner) banner.classList.remove('hidden');

    playTone(330, 'triangle', 0.2, 0);
    speakFrench(current.speech_text || current.french);

    document.getElementById('typingRetryCount').textContent = t.retryCount;
    const qBadge = document.getElementById('typingQueueBadge');
    if (qBadge) {
      qBadge.classList.remove('hidden');
      document.getElementById('typingQueueCount').textContent = t.mistakeQueue.length;
    }
  }

  function skipTypingWord() {
    flashShortcutKey('hkKeySkip');
    const t = state.typing;
    const current = t.items[t.currentIndex];
    if (current) {
      t.retryCount++;
      if (!t.mistakeQueue.some(w => w.id === current.id)) {
        t.mistakeQueue.push(current);
      }
      showToast(`Đã bỏ qua: "${current.french}" (Đã lưu vào hàng đợi ôn lại)`, '⏭️');
    }
    nextTypingWord();
  }

  function stripAccents(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
  }

  function normalizeFrenchText(str) {
    return str
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .replace(/\(.*?\)/g, '')
      .replace(/[\*\,\.\;\!\?]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function buildAcceptedFrenchForms(frenchText, speechText) {
    const forms = new Set();
    const addVariants = (raw) => {
      if (!raw) return;
      forms.add(normalizeFrenchText(raw));
      forms.add(normalizeFrenchText(raw.replace(/\((e|le|ne)\)/gi, '$1')));
    };

    addVariants(frenchText);
    if (speechText) addVariants(speechText);
    frenchText.split('/').forEach((part, idx) => {
      addVariants(part);
      if (idx > 0 && /^un\(e\)\s+/i.test(frenchText.trim())) {
        addVariants('une ' + part.trim());
      }
    });
    forms.delete('');
    return Array.from(forms);
  }

  function checkTypingAnswer() {
    flashShortcutKey('hkKeyEnter');
    const t = state.typing;
    const input = document.getElementById('typingInput');
    const current = t.items[t.currentIndex];
    if (!input || !current) return;

    // If answer was already revealed or answered, Enter advances to next word!
    if (t.hasAnswered) {
      nextTypingWord();
      return;
    }

    const rawVal = input.value.trim();
    if (!rawVal) {
      input.focus();
      return;
    }

    const userVal = normalizeFrenchText(rawVal);
    const acceptedForms = buildAcceptedFrenchForms(current.french, current.speech_text || '');
    const isExactMatch = acceptedForms.includes(userVal);

    // Lenient accent check
    const userNoAccent = stripAccents(userVal);
    const isLenientMatch = t.lenientAccents && acceptedForms.some(form => stripAccents(form) === userNoAccent);

    const isMatch = isExactMatch || isLenientMatch;

    const banner = document.getElementById('typingResultBanner');
    const content = document.getElementById('typingBannerContent');
    banner.classList.remove('hidden');

    if (isMatch) {
      t.hasAnswered = true;
      input.className = 'zen-input correct-glow';
      banner.className = 'zen-result-banner success';

      if (isLenientMatch && !isExactMatch) {
        content.innerHTML = isTouchDevice()
          ? `✅ Đúng nghĩa (chú ý dấu): <strong>${current.french}</strong> (+10 XP)`
          : `✅ Đúng nghĩa (nhưng cần chú ý dấu): <strong>${current.french}</strong> (+10 XP) — Bấm <strong>Enter</strong> để tiếp`;
        addXp(10);
      } else {
        content.innerHTML = isTouchDevice()
          ? `🎉 Chính xác: <strong>${current.french}</strong> (+15 XP)`
          : `🎉 Chính xác hoàn hảo: <strong>${current.french}</strong> (+15 XP) — Bấm <strong>Enter</strong> để tiếp`;
        addXp(15);
      }

      t.correctCount++;
      updateLeitner(current.id, true);
      playSuccessSound();
      speakFrench(current.speech_text || current.french);

      // If it was in mistake queue, remove it
      t.mistakeQueue = t.mistakeQueue.filter(w => w.id !== current.id);

      if (!state.progress.mastered.includes(current.id)) {
        state.progress.mastered.push(current.id);
        saveProgress();
      }

      // Automatically advance after 1.4s, or user can hit Enter instantly!
      setTimeout(() => {
        if (t.hasAnswered && banner.classList.contains('success')) {
          nextTypingWord();
        }
      }, 1400);
    } else {
      input.className = 'zen-input wrong-glow';
      banner.className = 'zen-result-banner error';
      content.innerHTML = isTouchDevice()
        ? `❌ Chưa chính xác. Gõ lại hoặc chạm <strong>👁️ Đáp án</strong> bên dưới`
        : `❌ Chưa chính xác. Gõ lại hoặc bấm <kbd>Ctrl+Enter</kbd> để xem đáp án`;
      t.retryCount++;
      updateLeitner(current.id, false);
      playWrongSound();

      if (!t.mistakeQueue.some(w => w.id === current.id)) {
        t.mistakeQueue.push(current);
      }

      if (!state.progress.learning.includes(current.id)) {
        state.progress.learning.push(current.id);
        saveProgress();
      }

      // Offer hint slot
      if (t.revealedLettersCount === 0) {
        t.revealedLettersCount = 1;
        renderProgressiveHints();
      }
    }

    document.getElementById('typingCorrectCount').textContent = t.correctCount;
    document.getElementById('typingRetryCount').textContent = t.retryCount;
    const qBadge = document.getElementById('typingQueueBadge');
    if (qBadge) {
      if (t.mistakeQueue.length > 0) {
        qBadge.classList.remove('hidden');
        document.getElementById('typingQueueCount').textContent = t.mistakeQueue.length;
      }
    }
  }

  function nextTypingWord() {
    const t = state.typing;
    const items = t.items;

    if (t.currentIndex + 1 < items.length) {
      t.currentIndex++;
    } else if (t.mistakeQueue.length > 0) {
      // Pull words from mistake queue for reinforcement!
      showToast(`Bắt đầu luyện tập lại ${t.mistakeQueue.length} từ trong hàng đợi!`, '🔁');
      t.items = [...t.mistakeQueue];
      t.mistakeQueue = [];
      t.currentIndex = 0;
    } else {
      showToast('Tuyệt vời! Bạn đã hoàn thành toàn bộ danh sách từ vựng!', '🎉');
      t.currentIndex = 0;
    }

    renderTypingQuestion();
  }

  // Visual shortcut flash helper
  function flashShortcutKey(keyId) {
    const el = document.getElementById(keyId);
    if (el) {
      el.classList.add('active-press');
      setTimeout(() => el.classList.remove('active-press'), 180);
    }
  }

  // Realtime Smart Accent Auto-Replace on Typing
  function handleSmartAccents(input, e) {
    if (!state.typing.smartAccents) return;

    const val = input.value;
    const pos = input.selectionStart;
    if (pos === 0) return;

    // Trigger replacements based on last 2 chars
    const twoChars = val.slice(Math.max(0, pos - 2), pos);
    const replacements = {
      "e'": "é",
      "e`": "è",
      "e^": "ê",
      "e\"": "ë",
      "e1": "é",
      "e2": "è",
      "e3": "ê",
      "a`": "à",
      "a^": "â",
      "u`": "ù",
      "u^": "û",
      "i^": "î",
      "i\"": "ï",
      "o^": "ô",
      "c,": "ç",
      "c5": "ç"
    };

    if (replacements[twoChars]) {
      const rep = replacements[twoChars];
      const newVal = val.slice(0, pos - 2) + rep + val.slice(pos);
      input.value = newVal;
      input.setSelectionRange(pos - 1, pos - 1);
    }
  }

  function initTypingEvents() {
    const form = document.getElementById('typingForm');
    const input = document.getElementById('typingInput');

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      checkTypingAnswer();
    });

    // Smart Accents input listener
    input?.addEventListener('input', (e) => {
      handleSmartAccents(input, e);
    });

    // Master Keyboard-First Interceptor (Works while inside the input box!)
    input?.addEventListener('keydown', (e) => {
      // 1. Enter: Check answer OR Next word
      if (e.key === 'Enter') {
        if (e.ctrlKey) {
          e.preventDefault();
          revealTypingAnswer();
          return;
        }
        // Let form submit naturally or advance if already checked
        if (state.typing.hasAnswered) {
          e.preventDefault();
          nextTypingWord();
          return;
        }
      }

      // 2. Tab: Progressive Hint (Prevent blur!)
      if (e.key === 'Tab') {
        e.preventDefault();
        giveProgressiveHint();
        return;
      }

      // 3. Ctrl + Space / F3: Replay pronunciation
      if ((e.ctrlKey && e.code === 'Space') || e.key === 'F3') {
        e.preventDefault();
        flashShortcutKey('hkKeyAudio');
        const current = state.typing.items[state.typing.currentIndex];
        if (current) speakFrench(current.speech_text || current.french, 1.0);
        return;
      }

      // 4. F4 / Ctrl + Shift + Space: Slow replay 0.6x
      if (e.key === 'F4' || (e.ctrlKey && e.shiftKey && e.code === 'Space')) {
        e.preventDefault();
        flashShortcutKey('hkKeySlowAudio');
        const current = state.typing.items[state.typing.currentIndex];
        if (current) speakFrench(current.speech_text || current.french, 0.6);
        return;
      }

      // 5. Esc or Alt + ArrowRight: Skip word
      if (e.key === 'Escape' || (e.altKey && e.key === 'ArrowRight')) {
        e.preventDefault();
        skipTypingWord();
        return;
      }

      // 6. Ctrl + M or Alt + M: Toggle Meaning (Blind Dictée peek)
      if ((e.ctrlKey && (e.key === 'm' || e.key === 'M')) || (e.altKey && (e.key === 'm' || e.key === 'M'))) {
        e.preventDefault();
        toggleTypingMeaning();
        return;
      }

      // 7. F8 or Alt + S: Shuffle words list
      if (e.key === 'F8' || (e.altKey && (e.key === 's' || e.key === 'S'))) {
        e.preventDefault();
        shuffleTypingWords();
        return;
      }
    });

    // Window level shortcut for F8 when on typing tab
    window.addEventListener('keydown', (e) => {
      if (state.currentTab === 'typing' && (e.key === 'F8' || (e.altKey && (e.key === 's' || e.key === 'S')))) {
        if (document.activeElement !== input) {
          e.preventDefault();
          shuffleTypingWords();
        }
      }
    });

    // Buttons
    document.getElementById('typingNextBtn')?.addEventListener('click', nextTypingWord);
    document.getElementById('typingSkipBtn')?.addEventListener('click', skipTypingWord);
    document.getElementById('typingRevealBtn')?.addEventListener('click', revealTypingAnswer);
    document.getElementById('typingHintBtn')?.addEventListener('click', giveProgressiveHint);
    document.getElementById('typingToggleMeaningBtn')?.addEventListener('click', toggleTypingMeaning);
    document.getElementById('dicteeBlurMask')?.addEventListener('click', toggleTypingMeaning);

    document.getElementById('typingSpeakBtn')?.addEventListener('click', () => {
      flashShortcutKey('hkKeyAudio');
      const current = state.typing.items[state.typing.currentIndex];
      if (current) speakFrench(current.speech_text || current.french, 1.0);
      input?.focus();
    });

    document.getElementById('typingSpeakSlowBtn')?.addEventListener('click', () => {
      flashShortcutKey('hkKeySlowAudio');
      const current = state.typing.items[state.typing.currentIndex];
      if (current) speakFrench(current.speech_text || current.french, 0.6);
      input?.focus();
    });

    function shuffleTypingWords() {
      flashShortcutKey('hkKeyShuffle');
      state.typing.items.sort(() => Math.random() - 0.5);
      state.typing.currentIndex = 0;
      state.typing.mistakeQueue = [];
      renderTypingQuestion();
      showToast(`Đã xáo trộn ngẫu nhiên ${state.typing.items.length} từ vựng!`, '🔀');
    }

    document.getElementById('typingShuffleBtn')?.addEventListener('click', () => {
      shuffleTypingWords();
      if (!isTouchDevice()) input?.focus();
    });

    // Touch & Click bindings for bottom shortcut dock buttons
    document.getElementById('hkKeyTab')?.addEventListener('click', giveProgressiveHint);
    document.getElementById('hkKeyEnter')?.addEventListener('click', () => {
      if (state.typing.hasAnswered) nextTypingWord();
      else checkTypingAnswer();
    });
    document.getElementById('hkKeyReveal')?.addEventListener('click', revealTypingAnswer);
    document.getElementById('hkKeyAudio')?.addEventListener('click', () => {
      flashShortcutKey('hkKeyAudio');
      const current = state.typing.items[state.typing.currentIndex];
      if (current) speakFrench(current.speech_text || current.french, 1.0);
    });
    document.getElementById('hkKeySlowAudio')?.addEventListener('click', () => {
      flashShortcutKey('hkKeySlowAudio');
      const current = state.typing.items[state.typing.currentIndex];
      if (current) speakFrench(current.speech_text || current.french, 0.6);
    });
    document.getElementById('hkKeySkip')?.addEventListener('click', skipTypingWord);
    document.getElementById('hkKeyMeaning')?.addEventListener('click', toggleTypingMeaning);
    document.getElementById('hkKeyShuffle')?.addEventListener('click', shuffleTypingWords);

    // Mode Pill Switches (Normal Typing vs Pure Dictée)
    document.getElementById('btnModeVocabTyping')?.addEventListener('click', () => {
      document.getElementById('btnModeVocabTyping').classList.add('active');
      document.getElementById('btnModePureDictee').classList.remove('active');
      state.typing.mode = 'normal';
      state.typing.meaningVisible = true;
      renderTypingQuestion();
      showToast('Đã chuyển sang chế độ: Nhìn nghĩa gõ từ', '✍️');
    });

    document.getElementById('btnModePureDictee')?.addEventListener('click', () => {
      document.getElementById('btnModePureDictee').classList.add('active');
      document.getElementById('btnModeVocabTyping').classList.remove('active');
      state.typing.mode = 'dictee';
      state.typing.meaningVisible = false;
      renderTypingQuestion();
      showToast('Đã chuyển sang chế độ: Dictée Nghe Chép Chính Tả (Nghĩa bị ẩn)', '🎧');
    });

    // Toggle Accents Drawer (auto-open on mobile/touch for 1-tap French accents)
    const btnToggleAccents = document.getElementById('btnToggleAccents');
    const accentsDrawer = document.getElementById('zenAccentsDrawer');
    if (isTouchDevice() && accentsDrawer && btnToggleAccents) {
      accentsDrawer.classList.remove('hidden');
      btnToggleAccents.textContent = 'Thu gọn ▴';
    }
    btnToggleAccents?.addEventListener('click', () => {
      const isHidden = accentsDrawer.classList.toggle('hidden');
      btnToggleAccents.textContent = isHidden ? 'Ký tự đặc biệt ▾' : 'Thu gọn ▴';
      if (!isTouchDevice()) input?.focus();
    });

    // Toggle Checkboxes
    document.getElementById('chkSmartAccents')?.addEventListener('change', (e) => {
      state.typing.smartAccents = e.target.checked;
      showToast(state.typing.smartAccents ? 'Đã bật tự sửa dấu thông minh (e\'➔é, c,➔ç)' : 'Đã tắt tự sửa dấu thông minh', '⚡');
      if (!isTouchDevice()) input?.focus();
    });

    document.getElementById('chkLenientAccents')?.addEventListener('change', (e) => {
      state.typing.lenientAccents = e.target.checked;
      showToast(state.typing.lenientAccents ? 'Đã bật chấm dấu linh hoạt (chấp nhận từ không dấu)' : 'Đã bật kiểm tra dấu khắt khe', '🔤');
      if (!isTouchDevice()) input?.focus();
    });

    // Virtual Accent Buttons (prevent mobile keyboard blur & append at cursor)
    document.querySelectorAll('.zen-acc-btn, .accent-btn').forEach(btn => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        const char = btn.dataset.char;
        if (!input) return;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        input.value = input.value.substring(0, start) + char + input.value.substring(end);
        input.focus();
        input.setSelectionRange(start + 1, start + 1);
      });
    });
  }

  // ==========================================================================
  // 6. SPEED SPRINT 60S CONTROLLER (MỚI)
  // ==========================================================================
  function initSprint() {
    document.getElementById('sprintIntroCard').classList.remove('hidden');
    document.getElementById('sprintArena').classList.add('hidden');
    document.getElementById('sprintResultsCard').classList.add('hidden');
    document.getElementById('sprintHighScore').textContent = state.progress.sprintHighScore;
  }

  function startSprint() {
    const s = state.sprint;
    const pool = getFilteredVocab();
    s.items = pool.sort(() => Math.random() - 0.5);
    s.currentIndex = 0;
    s.timer = 60;
    s.score = 0;
    s.multiplier = 1;
    s.streak = 0;
    s.totalAnswered = 0;
    s.correctCount = 0;
    s.isRunning = true;

    document.getElementById('sprintIntroCard').classList.add('hidden');
    document.getElementById('sprintResultsCard').classList.add('hidden');
    document.getElementById('sprintArena').classList.remove('hidden');

    document.getElementById('sprintTimerNum').textContent = '60';
    document.getElementById('sprintScoreVal').textContent = '0';
    document.getElementById('sprintMultiplier').textContent = 'x1 COMBO';

    clearInterval(s.timerInterval);
    s.timerInterval = setInterval(() => {
      s.timer--;
      document.getElementById('sprintTimerNum').textContent = s.timer;
      if (s.timer <= 0) {
        clearInterval(s.timerInterval);
        finishSprint();
      }
    }, 1000);

    generateSprintQuestion();
  }

  function generateSprintQuestion() {
    const s = state.sprint;
    if (s.currentIndex >= s.items.length) {
      s.items = s.items.sort(() => Math.random() - 0.5);
      s.currentIndex = 0;
    }

    const currentWord = s.items[s.currentIndex];
    // 50% probability true match, 50% false match
    const isActuallyCorrect = Math.random() > 0.5;
    let displayVi = currentWord.vietnamese;

    if (!isActuallyCorrect) {
      // Pick random false meaning
      const randomOther = allVocab.filter(w => w.id !== currentWord.id);
      displayVi = randomOther[Math.floor(Math.random() * randomOther.length)].vietnamese;
    }

    s.currentQuestion = {
      word: currentWord,
      displayVi: displayVi,
      isCorrect: isActuallyCorrect
    };

    document.getElementById('sprintPromptFr').textContent = currentWord.french;
    document.getElementById('sprintPromptVi').textContent = displayVi;
  }

  function handleSprintAnswer(userSaidTrue) {
    const s = state.sprint;
    if (!s.isRunning || !s.currentQuestion) return;

    s.totalAnswered++;
    const isAnswerRight = (userSaidTrue === s.currentQuestion.isCorrect);
    const indicator = document.getElementById('sprintFlashIndicator');

    if (isAnswerRight) {
      s.correctCount++;
      s.streak++;
      if (s.streak >= 8) s.multiplier = 4;
      else if (s.streak >= 5) s.multiplier = 3;
      else if (s.streak >= 3) s.multiplier = 2;
      else s.multiplier = 1;

      const gainedScore = 10 * s.multiplier;
      s.score += gainedScore;
      addXp(3);
      playSuccessSound();

      indicator.className = 'sprint-flash-indicator flash-green';
    } else {
      s.streak = 0;
      s.multiplier = 1;
      playWrongSound();
      indicator.className = 'sprint-flash-indicator flash-red';
    }

    setTimeout(() => {
      indicator.className = 'sprint-flash-indicator';
    }, 200);

    document.getElementById('sprintScoreVal').textContent = s.score;
    document.getElementById('sprintMultiplier').textContent = `x${s.multiplier} COMBO (🔥 ${s.streak})`;

    s.currentIndex++;
    generateSprintQuestion();
  }

  function finishSprint() {
    const s = state.sprint;
    s.isRunning = false;
    clearInterval(s.timerInterval);

    document.getElementById('sprintArena').classList.add('hidden');
    document.getElementById('sprintResultsCard').classList.remove('hidden');

    const sprintFinalScoreEl = document.getElementById('sprintFinalScore');
    if (sprintFinalScoreEl) sprintFinalScoreEl.textContent = s.score;
    const sprintTotalAnsweredEl = document.getElementById('sprintTotalAnswered');
    if (sprintTotalAnsweredEl) sprintTotalAnsweredEl.textContent = s.totalAnswered;
    const sprintCorrectCountEl = document.getElementById('sprintCorrectCount');
    if (sprintCorrectCountEl) sprintCorrectCountEl.textContent = s.correctCount;

    const acc = s.totalAnswered > 0 ? Math.round((s.correctCount / s.totalAnswered) * 100) : 0;
    const sprintAccuracyEl = document.getElementById('sprintAccuracy');
    if (sprintAccuracyEl) sprintAccuracyEl.textContent = `${acc}%`;

    if (s.score > state.progress.sprintHighScore) {
      state.progress.sprintHighScore = s.score;
      saveProgress();
      document.getElementById('sprintResultMsg').textContent = `🎉 KỶ LỤC MỚI! Điểm số cao nhất: ${s.score}!`;
      playFanfare();
    } else {
      document.getElementById('sprintResultMsg').textContent = `Hoàn thành xuất sắc 60 giây đua tốc độ!`;
      playSuccessSound();
    }
  }

  function initSprintEvents() {
    document.getElementById('btnStartSprint')?.addEventListener('click', startSprint);
    document.getElementById('btnRetrySprint')?.addEventListener('click', startSprint);
    document.getElementById('btnExitSprint')?.addEventListener('click', () => switchTab('dashboard'));

    document.getElementById('btnSprintTrue')?.addEventListener('click', () => handleSprintAnswer(true));
    document.getElementById('btnSprintFalse')?.addEventListener('click', () => handleSprintAnswer(false));

    window.addEventListener('keydown', (e) => {
      if (state.currentTab !== 'sprint' || !state.sprint.isRunning) return;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSprintAnswer(false);
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleSprintAnswer(true);
      }
    });
  }

  // ==========================================================================
  // 7. SCRAMBLE / ANAGRAM CONTROLLER (MỚI)
  // ==========================================================================
  function initScramble() {
    const pool = getFilteredVocab();
    state.scramble.items = pool.sort(() => Math.random() - 0.5);
    state.scramble.currentIndex = 0;
    renderScrambleWord();
  }

  function renderScrambleWord() {
    const sc = state.scramble;
    if (sc.currentIndex >= sc.items.length) {
      sc.currentIndex = 0;
    }

    const currentWord = sc.items[sc.currentIndex];
    const total = sc.items.length;

    document.getElementById('scrambleCounter').textContent = `Từ ${sc.currentIndex + 1} / ${total}`;
    document.getElementById('scrambleCategoryBadge').textContent = `${currentWord.category_id}. ${currentWord.subcategory}`;
    document.getElementById('scrambleViMeaning').textContent = currentWord.vietnamese;

    // Clean word for anagram (e.g. "bonjour" or "un homme")
    const cleanWord = currentWord.french.replace(/\(.*?\)/g, '').split('/')[0].trim().toLowerCase();
    sc.targetWord = cleanWord;
    document.getElementById('scrambleSubtext').textContent = `Gợi ý: ${cleanWord.length} ký tự (${currentWord.pos_label || 'Từ vựng'})`;

    // Break letters
    const letters = cleanWord.split('');
    sc.cleanLetters = letters;

    // Create available letter bank (shuffled)
    const letterTiles = letters
      .filter(ch => ch !== ' ' && ch !== "'" && ch !== '-')
      .map((ch, idx) => ({ id: `tile_${idx}`, char: ch, used: false }))
      .sort(() => Math.random() - 0.5);

    sc.availableTiles = letterTiles;
    sc.slottedLetters = new Array(letters.length).fill(null);

    // Auto fill spaces and hyphens
    letters.forEach((ch, idx) => {
      if (ch === ' ' || ch === "'" || ch === '-') {
        sc.slottedLetters[idx] = { tileId: null, char: ch, fixed: true };
      }
    });

    renderScrambleSlots();
    renderScrambleTiles();
    document.getElementById('scrambleFeedback').className = 'scramble-feedback hidden';
  }

  function renderScrambleSlots() {
    const container = document.getElementById('scrambleSlots');
    container.innerHTML = '';

    state.scramble.cleanLetters.forEach((targetChar, idx) => {
      const slot = document.createElement('div');
      slot.className = 'scramble-slot';

      const slotted = state.scramble.slottedLetters[idx];
      if (targetChar === ' ') {
        slot.className = 'scramble-slot space-slot';
      } else if (targetChar === "'" || targetChar === '-') {
        slot.className = 'scramble-slot filled';
        slot.textContent = targetChar;
      } else if (slotted) {
        slot.className = 'scramble-slot filled';
        slot.textContent = slotted.char;
        // Click to return tile
        slot.addEventListener('click', () => returnScrambleTile(idx));
      } else {
        slot.textContent = '';
      }

      container.appendChild(slot);
    });
  }

  function renderScrambleTiles() {
    const container = document.getElementById('scrambleTiles');
    container.innerHTML = '';

    state.scramble.availableTiles.forEach(tile => {
      const btn = document.createElement('button');
      btn.className = 'scramble-tile-btn';
      btn.textContent = tile.char;
      btn.disabled = tile.used;

      btn.addEventListener('click', () => placeScrambleTile(tile));
      container.appendChild(btn);
    });
  }

  function placeScrambleTile(tile) {
    if (tile.used) return;
    const sc = state.scramble;

    // Find first empty slot
    const emptyIndex = sc.slottedLetters.findIndex(s => s === null);
    if (emptyIndex === -1) return;

    tile.used = true;
    sc.slottedLetters[emptyIndex] = { tileId: tile.id, char: tile.char };

    playTone(550, 'sine', 0.05, 0);
    renderScrambleSlots();
    renderScrambleTiles();

    checkScrambleCompletion();
  }

  function returnScrambleTile(slotIndex) {
    const sc = state.scramble;
    const slotted = sc.slottedLetters[slotIndex];
    if (!slotted || slotted.fixed) return;

    const tile = sc.availableTiles.find(t => t.id === slotted.tileId);
    if (tile) tile.used = false;

    sc.slottedLetters[slotIndex] = null;
    playTone(400, 'sine', 0.05, 0);
    renderScrambleSlots();
    renderScrambleTiles();
  }

  function checkScrambleCompletion() {
    const sc = state.scramble;
    const isFull = !sc.slottedLetters.some(s => s === null);
    if (!isFull) return;

    const currentResult = sc.slottedLetters.map(s => s.char).join('');
    const feedback = document.getElementById('scrambleFeedback');
    feedback.classList.remove('hidden');

    if (currentResult === sc.targetWord) {
      feedback.className = 'scramble-feedback success';
      feedback.textContent = `🎉 CHÍNH XÁC! "${sc.targetWord}" (+20 XP)`;
      addXp(20);
      playSuccessSound();
      speakFrench(sc.targetWord);

      setTimeout(() => {
        sc.currentIndex++;
        renderScrambleWord();
      }, 1500);
    } else {
      feedback.className = 'scramble-feedback error';
      feedback.textContent = `❌ Chưa đúng thứ tự chữ cái, hãy kiểm tra lại!`;
      playWrongSound();
    }
  }

  function initScrambleEvents() {
    document.getElementById('scrambleSpeakBtn')?.addEventListener('click', () => {
      speakFrench(state.scramble.targetWord);
    });

    document.getElementById('btnScrambleClear')?.addEventListener('click', () => {
      state.scramble.availableTiles.forEach(t => t.used = false);
      state.scramble.slottedLetters = state.scramble.cleanLetters.map(ch => (ch === ' ' || ch === "'" || ch === '-') ? { tileId: null, char: ch, fixed: true } : null);
      renderScrambleSlots();
      renderScrambleTiles();
    });

    document.getElementById('btnScrambleHint')?.addEventListener('click', () => {
      const sc = state.scramble;
      // Find first empty or incorrect slot
      for (let i = 0; i < sc.cleanLetters.length; i++) {
        const expected = sc.cleanLetters[i];
        const slotted = sc.slottedLetters[i];
        if (!slotted || slotted.char !== expected) {
          if (slotted) returnScrambleTile(i);
          const freeTile = sc.availableTiles.find(t => !t.used && t.char === expected);
          if (freeTile) {
            freeTile.used = true;
            sc.slottedLetters[i] = { tileId: freeTile.id, char: expected };
            break;
          }
        }
      }
      renderScrambleSlots();
      renderScrambleTiles();
      checkScrambleCompletion();
    });

    document.getElementById('btnScrambleSkip')?.addEventListener('click', () => {
      state.scramble.currentIndex++;
      renderScrambleWord();
    });
  }

  // ==========================================================================
  // 8. MATCHING GAME CONTROLLER
  // ==========================================================================
  function initMatchingGame() {
    let pool = getFilteredVocab();
    if (pool.length < 6) pool = [...allVocab];

    const selected = [...pool].sort(() => Math.random() - 0.5).slice(0, 6);
    const cards = [];
    selected.forEach((item, index) => {
      cards.push({ id: `fr_${index}`, pairId: index, text: item.french, type: 'fr', raw: item });
      cards.push({ id: `vi_${index}`, pairId: index, text: item.vietnamese, type: 'vi', raw: item });
    });

    state.matching.cards = cards.sort(() => Math.random() - 0.5);
    state.matching.firstCard = null;
    state.matching.secondCard = null;
    state.matching.matchedPairs = 0;
    state.matching.totalPairs = 6;
    state.matching.tries = 0;
    state.matching.isLocked = false;
    state.matching.timerSeconds = 0;

    clearInterval(state.matching.timerInterval);
    state.matching.timerInterval = setInterval(() => {
      state.matching.timerSeconds++;
      const mins = String(Math.floor(state.matching.timerSeconds / 60)).padStart(2, '0');
      const secs = String(state.matching.timerSeconds % 60).padStart(2, '0');
      const timerEl = document.getElementById('matchTimer');
      if (timerEl) timerEl.textContent = `${mins}:${secs}`;
    }, 1000);

    renderMatchingBoard();
  }

  function renderMatchingBoard() {
    const board = document.getElementById('matchingBoard');
    const victoryCard = document.getElementById('matchVictoryCard');
    if (!board) return;

    board.classList.remove('hidden');
    victoryCard.classList.add('hidden');
    board.innerHTML = '';

    document.getElementById('matchPairsRemaining').textContent = `${state.matching.totalPairs - state.matching.matchedPairs}/${state.matching.totalPairs}`;
    document.getElementById('matchTriesCount').textContent = state.matching.tries;

    state.matching.cards.forEach(card => {
      const cardEl = document.createElement('div');
      cardEl.className = 'match-card';
      cardEl.dataset.id = card.id;
      cardEl.textContent = card.text;

      cardEl.addEventListener('click', () => handleCardClick(card, cardEl));
      board.appendChild(cardEl);
    });
  }

  function handleCardClick(card, cardEl) {
    const m = state.matching;
    if (m.isLocked || cardEl.classList.contains('matched') || cardEl.classList.contains('selected')) {
      return;
    }

    cardEl.classList.add('selected');
    playTone(600, 'sine', 0.05, 0);

    if (card.type === 'fr') {
      speakFrench(card.raw.speech_text || card.raw.french);
    }

    if (!m.firstCard) {
      m.firstCard = { card, el: cardEl };
    } else {
      m.secondCard = { card, el: cardEl };
      m.tries++;
      document.getElementById('matchTriesCount').textContent = m.tries;
      checkMatch();
    }
  }

  function checkMatch() {
    const m = state.matching;
    m.isLocked = true;

    const isMatch = m.firstCard.card.pairId === m.secondCard.card.pairId &&
                    m.firstCard.card.type !== m.secondCard.card.type;

    if (isMatch) {
      m.firstCard.el.classList.remove('selected');
      m.secondCard.el.classList.remove('selected');
      m.firstCard.el.classList.add('matched');
      m.secondCard.el.classList.add('matched');

      m.matchedPairs++;
      addXp(10);
      document.getElementById('matchPairsRemaining').textContent = `${m.totalPairs - m.matchedPairs}/${m.totalPairs}`;
      playSuccessSound();

      m.firstCard = null;
      m.secondCard = null;
      m.isLocked = false;

      if (m.matchedPairs === m.totalPairs) {
        finishMatchingGame();
      }
    } else {
      m.firstCard.el.classList.add('wrong');
      m.secondCard.el.classList.add('wrong');
      playWrongSound();

      setTimeout(() => {
        m.firstCard.el.classList.remove('selected', 'wrong');
        m.secondCard.el.classList.remove('selected', 'wrong');
        m.firstCard = null;
        m.secondCard = null;
        m.isLocked = false;
      }, 700);
    }
  }

  function finishMatchingGame() {
    clearInterval(state.matching.timerInterval);
    playFanfare();
    addXp(30);

    const mins = String(Math.floor(state.matching.timerSeconds / 60)).padStart(2, '0');
    const secs = String(state.matching.timerSeconds % 60).padStart(2, '0');

    document.getElementById('matchingBoard').classList.add('hidden');
    const victory = document.getElementById('matchVictoryCard');
    victory.classList.remove('hidden');

    document.getElementById('matchVictoryDesc').textContent = `Tuyệt vời! Bạn đã ghép đúng tất cả ${state.matching.totalPairs} cặp trong thời gian ${mins}:${secs} với ${state.matching.tries} lần thử (+30 XP).`;
  }

  function initMatchingEvents() {
    document.getElementById('matchRestartBtn')?.addEventListener('click', initMatchingGame);
    document.getElementById('matchPlayAgainBtn')?.addEventListener('click', initMatchingGame);
  }

  // ==========================================================================
  // 9. EXPLORER & PRINTABLE CHEAT SHEET
  // ==========================================================================
  function renderExplorer() {
    const listEl = document.getElementById('vocabItemsList');
    if (!listEl) return;

    let items = getFilteredVocab();
    const q = (state.explorer.searchQuery || '').trim().toLowerCase();
    if (q) {
      items = items.filter(w =>
        w.french.toLowerCase().includes(q) ||
        w.vietnamese.toLowerCase().includes(q) ||
        (w.subcategory && w.subcategory.toLowerCase().includes(q))
      );
    }

    const status = state.explorer.statusFilter;
    if (status === 'mastered') {
      items = items.filter(w => state.progress.mastered.includes(w.id));
    } else if (status === 'learning') {
      items = items.filter(w => state.progress.learning.includes(w.id));
    } else if (status === 'new') {
      items = items.filter(w => !state.progress.mastered.includes(w.id) && !state.progress.learning.includes(w.id));
    } else if (status === 'starred') {
      items = items.filter(w => state.progress.starred.includes(w.id));
    }

    const totalAll = getFilteredVocab().length;
    const chipAllCountEl = document.getElementById('chipAllCount');
    if (chipAllCountEl) chipAllCountEl.textContent = totalAll;
    const chipMasteredCountEl = document.getElementById('chipMasteredCount');
    if (chipMasteredCountEl) chipMasteredCountEl.textContent = getFilteredVocab().filter(w => state.progress.mastered.includes(w.id)).length;
    const chipLearningCountEl = document.getElementById('chipLearningCount');
    if (chipLearningCountEl) chipLearningCountEl.textContent = getFilteredVocab().filter(w => state.progress.learning.includes(w.id)).length;
    const chipNewCountEl = document.getElementById('chipNewCount');
    if (chipNewCountEl) chipNewCountEl.textContent = getFilteredVocab().filter(w => !state.progress.mastered.includes(w.id) && !state.progress.learning.includes(w.id)).length;
    const chipStarredCountEl = document.getElementById('chipStarredCount');
    if (chipStarredCountEl) chipStarredCountEl.textContent = getFilteredVocab().filter(w => state.progress.starred.includes(w.id)).length;
    const explorerFilteredCountEl = document.getElementById('explorerFilteredCount');
    if (explorerFilteredCountEl) explorerFilteredCountEl.textContent = items.length;

    listEl.innerHTML = '';

    if (items.length === 0) {
      listEl.innerHTML = `<div style="text-align:center; padding: 40px; color: var(--text-muted);">Không tìm thấy từ vựng nào khớp với bộ lọc.</div>`;
      return;
    }

    const fragment = document.createDocumentFragment();
    items.forEach((w) => {
      const isMastered = state.progress.mastered.includes(w.id);
      const isLearning = state.progress.learning.includes(w.id);
      const isStarred = state.progress.starred.includes(w.id);

      let statusBadge = '<span class="row-status-tag status-new">Chưa học</span>';
      if (isMastered) statusBadge = '<span class="row-status-tag status-mastered">Đã thuộc</span>';
      else if (isLearning) statusBadge = '<span class="row-status-tag status-learning">Đang học</span>';

      const row = document.createElement('div');
      row.className = 'vocab-row';
      row.innerHTML = `
        <div class="vocab-row-left">
          <span class="row-num">#${w.num}</span>
          <span class="row-french">${w.french}</span>
          <span class="row-vietnamese">${w.vietnamese}</span>
        </div>
        <div class="row-tags">
          ${w.is_new ? '<span class="row-pos-tag" style="color:var(--primary);border-color:var(--primary-light);background:var(--primary-light);">Mới</span>' : ''}
          <span class="row-pos-tag">${w.subcategory || w.pos_label}</span>
          ${statusBadge}
        </div>
        <div class="vocab-row-actions">
          <button class="row-btn speak-btn" title="Nghe phát âm">🔊</button>
          <button class="row-btn pron-btn" title="Luyện phát âm & bắt lỗi từ này">🎤</button>
          <button class="row-btn star-btn ${isStarred ? 'star-active' : ''}" title="Gắn sao">${isStarred ? '★' : '☆'}</button>
        </div>
      `;

      row.querySelector('.speak-btn').addEventListener('click', () => {
        speakFrench(w.speech_text || w.french);
      });

      row.querySelector('.pron-btn').addEventListener('click', () => {
        openWordInSpeaking(w);
      });

      row.querySelector('.star-btn').addEventListener('click', (e) => {
        const starBtn = e.currentTarget;
        const idx = state.progress.starred.indexOf(w.id);
        if (idx >= 0) {
          state.progress.starred.splice(idx, 1);
          starBtn.classList.remove('star-active');
          starBtn.textContent = '☆';
        } else {
          state.progress.starred.push(w.id);
          starBtn.classList.add('star-active');
          starBtn.textContent = '★';
        }
        saveProgress();
      });

      fragment.appendChild(row);
    });
    listEl.appendChild(fragment);
  }

  function initExplorerEvents() {
    document.getElementById('explorerSearchInput')?.addEventListener('input', (e) => {
      state.explorer.searchQuery = e.target.value;
      renderExplorer();
    });

    document.querySelectorAll('#statusFilterChips .chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#statusFilterChips .chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        state.explorer.statusFilter = chip.dataset.status;
        renderExplorer();
      });
    });

    document.getElementById('btnMarkAllMastered')?.addEventListener('click', () => {
      const items = getFilteredVocab();
      items.forEach(w => {
        if (!state.progress.mastered.includes(w.id)) {
          state.progress.mastered.push(w.id);
          state.progress.learning = state.progress.learning.filter(id => id !== w.id);
        }
      });
      saveProgress();
      renderExplorer();
      showToast(`Đã đánh dấu ${items.length} từ là "Đã thuộc"!`, '✅');
    });

    document.getElementById('btnMarkAllReset')?.addEventListener('click', () => {
      const items = getFilteredVocab();
      const ids = items.map(w => w.id);
      state.progress.mastered = state.progress.mastered.filter(id => !ids.includes(id));
      state.progress.learning = state.progress.learning.filter(id => !ids.includes(id));
      saveProgress();
      renderExplorer();
      showToast(`Đã đặt lại trạng thái cho ${items.length} từ!`, '🔄');
    });
  }

  // --- PRINTABLE CHEAT SHEET MODAL ---
  function initPrintModal() {
    const modal = document.getElementById('printModal');
    const openBtn = document.getElementById('printCheatSheetBtn');
    const closeBtn = document.getElementById('btnClosePrintModal');
    const printSelect = document.getElementById('printTopicSelect');
    const previewContainer = document.getElementById('printPreviewContainer');
    const executeBtn = document.getElementById('btnExecutePrint');

    if (!modal || !openBtn) return;

    // Populate print topic options
    const newCount = allVocab.filter(w => w.is_new).length;
    printSelect.innerHTML = `<option value="all">Toàn bộ ${categories.length} chủ đề (${allVocab.length} từ)</option>`;
    if (newCount > 0) {
      const newOpt = document.createElement('option');
      newOpt.value = 'new';
      newOpt.textContent = `✨ Mới bổ sung (${newCount} từ)`;
      printSelect.appendChild(newOpt);
    }
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = `${cat.id}. ${cat.title} (${cat.count} từ)`;
      printSelect.appendChild(opt);
    });

    function updatePrintPreview() {
      const selectedVal = printSelect.value;
      let printItems = allVocab;
      if (selectedVal === 'new') {
        printItems = allVocab.filter(w => w.is_new);
      } else if (selectedVal !== 'all') {
        const catId = parseInt(selectedVal, 10);
        printItems = allVocab.filter(w => w.category_id === catId);
      }

      let html = `
        <table class="print-table">
          <thead>
            <tr>
              <th style="width: 40px">STT</th>
              <th style="width: 200px">Tiếng Pháp (Français)</th>
              <th style="width: 140px">Chuyên đề / Loại từ</th>
              <th>Nghĩa tiếng Việt</th>
            </tr>
          </thead>
          <tbody>
      `;

      printItems.forEach(w => {
        html += `
          <tr>
            <td>${w.num}</td>
            <td><strong>${w.french}</strong></td>
            <td>${w.subcategory}</td>
            <td>${w.vietnamese}</td>
          </tr>
        `;
      });

      html += '</tbody></table>';
      previewContainer.innerHTML = html;
    }

    openBtn.addEventListener('click', () => {
      modal.classList.remove('hidden');
      updatePrintPreview();
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    printSelect.addEventListener('change', updatePrintPreview);
    executeBtn.addEventListener('click', () => {
      window.print();
    });
  }

  // ==========================================================================
  // 10. PRONUNCIATION ERROR DETECTOR (fr-FR) & SHADOWING CONTROLLER
  // ==========================================================================
  const CONFUSABLE_PRONUNCIATION_PAIRS = [
    { id: 'pron_01', category_id: 0, subcategory: 'Cặp âm u / ou', pos_label: 'Nguyên âm tròn môi', french: 'tu', speech_text: 'tu', vietnamese: 'bạn (ngôi thứ 2 số ít)', contrast_hint: 'Dễ nhầm với "tout" (/tu/). Tròn môi chặt, lưỡi đặt ở vị trí chữ i để phát âm /y/.' },
    { id: 'pron_02', category_id: 0, subcategory: 'Cặp âm u / ou', pos_label: 'Nguyên âm tròn môi', french: 'tout', speech_text: 'tout', vietnamese: 'tất cả, toàn bộ', contrast_hint: 'Dễ nhầm với "tu" (/ty/). Kéo lưỡi ra sau và chu môi sâu hơn để phát âm /u/.' },
    { id: 'pron_03', category_id: 0, subcategory: 'Nối âm Liaison', pos_label: 'Cụm từ giao tiếp', french: 'vous avez', speech_text: 'vous avez', vietnamese: 'bạn có / các bạn có', contrast_hint: 'Nối âm /z/ giữa "vous" và "avez": đọc liền "vou-zavez", âm /z/ rung cổ họng.' },
    { id: 'pron_04', category_id: 0, subcategory: 'Âm câm cuối', pos_label: 'Phó từ thông dụng', french: 'beaucoup', speech_text: 'beaucoup', vietnamese: 'rất nhiều', contrast_hint: 'Âm "eau" đọc là /o/, âm "ou" là /u/, chữ "p" cuối câm hoàn toàn (/boku/).' },
    { id: 'pron_05', category_id: 0, subcategory: 'Cặp âm s / z', pos_label: 'Phân biệt phụ âm', french: 'ils sont', speech_text: 'ils sont', vietnamese: 'họ là / họ đang ở', contrast_hint: 'Dễ nhầm với "ils ont" (/ilzɔ̃/). Đọc rõ âm /s/ vô thanh (không rung cổ): "il-sông".' },
    { id: 'pron_06', category_id: 0, subcategory: 'Cặp âm s / z', pos_label: 'Nối âm Liaison', french: 'ils ont', speech_text: 'ils ont', vietnamese: 'họ có', contrast_hint: 'Dễ nhầm với "ils sont" (/ilsɔ̃/). Nối âm /z/ rung cổ rõ ràng: "il-zông".' },
    { id: 'pron_07', category_id: 0, subcategory: 'Cặp âm u / ou', pos_label: 'Phó từ vị trí', french: 'dessus', speech_text: 'dessus', vietnamese: 'ở bên trên', contrast_hint: 'Dễ nhầm với "dessous" (/dəsu/). Kết thúc bằng âm /y/ tròn môi chặt.' },
    { id: 'pron_08', category_id: 0, subcategory: 'Cặp âm u / ou', pos_label: 'Phó từ vị trí', french: 'dessous', speech_text: 'dessous', vietnamese: 'ở bên dưới', contrast_hint: 'Dễ nhầm với "dessus" (/dəsy/). Kết thúc bằng âm /u/ kéo lưỡi về sau.' },
    { id: 'pron_09', category_id: 0, subcategory: 'Âm r Pháp + u/ou', pos_label: 'Danh từ', french: 'la rue', speech_text: 'la rue', vietnamese: 'con đường, con phố', contrast_hint: 'Dễ nhầm với "la roue" (bánh xe). Rung nhẹ lưỡi gà ở âm "r" và kết thúc bằng âm /y/.' },
    { id: 'pron_10', category_id: 0, subcategory: 'Âm r Pháp + u/ou', pos_label: 'Danh từ', french: 'la roue', speech_text: 'la roue', vietnamese: 'bánh xe', contrast_hint: 'Dễ nhầm với "la rue" (con phố). Âm cuối là /u/ trầm và sâu.' },
    { id: 'pron_11', category_id: 0, subcategory: 'Cặp âm s / z', pos_label: 'Danh từ', french: 'le poisson', speech_text: 'le poisson', vietnamese: 'con cá', contrast_hint: 'Hai chữ "ss" đọc là /s/ không rung cổ. Nếu rung cổ thành /z/ sẽ thành "le poison" (thuốc độc)!' },
    { id: 'pron_12', category_id: 0, subcategory: 'Cặp âm s / z', pos_label: 'Danh từ', french: 'le poison', speech_text: 'le poison', vietnamese: 'thuốc độc', contrast_hint: 'Một chữ "s" giữa hai nguyên âm đọc là /z/ rung cổ họng.' },
    { id: 'pron_13', category_id: 0, subcategory: 'Nguyên âm mũi', pos_label: 'Tính từ', french: 'bon', speech_text: 'bon', vietnamese: 'tốt, ngon', contrast_hint: 'Âm mũi /ɔ̃/: tròn môi, đẩy hơi qua mũi, không bật chữ "n" ở cuối.' },
    { id: 'pron_14', category_id: 0, subcategory: 'Nguyên âm mũi', pos_label: 'Danh từ', french: 'un banc', speech_text: 'un banc', vietnamese: 'ghế dài công viên', contrast_hint: 'Âm mũi /ɑ̃/ (an/en): mở hàm rộng hơn so với "on", chữ "c" cuối câm.' },
    { id: 'pron_15', category_id: 0, subcategory: 'Nguyên âm mũi', pos_label: 'Danh từ', french: 'le vin', speech_text: 'le vin', vietnamese: 'rượu vang', contrast_hint: 'Âm mũi /ɛ̃/ (in/ain): khóe miệng hơi kéo ngang như cười nhẹ.' },
    { id: 'pron_16', category_id: 0, subcategory: 'Nguyên âm mũi', pos_label: 'Danh từ', french: 'le vent', speech_text: 'le vent', vietnamese: 'gió', contrast_hint: 'Âm mũi /ɑ̃/ (en): mở miệng rộng dọc, chữ "t" cuối câm.' },
    { id: 'pron_17', category_id: 0, subcategory: 'Âm r Pháp', pos_label: 'Giao tiếp', french: 'merci beaucoup', speech_text: 'merci beaucoup', vietnamese: 'cảm ơn rất nhiều', contrast_hint: 'Chú ý âm "r" Pháp nhẹ trong "merci" và âm "p" câm ở cuối "beaucoup".' },
    { id: 'pron_18', category_id: 0, subcategory: 'Nguyên âm mũi + r', pos_label: 'Giao tiếp', french: 'bonjour', speech_text: 'bonjour', vietnamese: 'xin chào', contrast_hint: 'Âm mũi "on" (/ɔ̃/) + âm "j" (/ʒ/ mềm) + âm "r" cuối nhẹ.' }
  ];

  const FRENCH_NUMBER_MAP = {
    '0': 'zéro', '1': 'un', '2': 'deux', '3': 'trois', '4': 'quatre',
    '5': 'cinq', '6': 'six', '7': 'sept', '8': 'huit', '9': 'neuf',
    '10': 'dix', '11': 'onze', '12': 'douze', '13': 'treize', '14': 'quatorze',
    '15': 'quinze', '16': 'seize', '17': 'dix sept', '18': 'dix huit', '19': 'dix neuf',
    '20': 'vingt', '30': 'trente', '40': 'quarante', '50': 'cinquante',
    '60': 'soixante', '70': 'soixante dix', '80': 'quatre vingt', '90': 'quatre vingt dix',
    '100': 'cent', '200': 'deux cent', '1000': 'mille',
    '1er': 'premier', '1ère': 'première', '1ere': 'première',
    '2e': 'deuxième', '2ème': 'deuxième', '2eme': 'deuxième',
    '3e': 'troisième', '3ème': 'troisième', '3eme': 'troisième'
  };

  function isIOSDevice() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function getSpeechRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function detectSpeakingCapabilities() {
    const hasSpeechRec = !!getSpeechRecognitionCtor();
    const hasMediaRecorder = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof window.MediaRecorder !== 'undefined');
    const isSecure = window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const ios = isIOSDevice();
    return { hasSpeechRec, hasMediaRecorder, isSecure, ios };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeSpokenFrench(str) {
    let s = normalizeFrenchText(str || '')
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      // 1990 French orthography reform: î and û are phonetically identical to i and u
      .replace(/î/g, 'i')
      .replace(/û/g, 'u')
      .replace(/[-–—]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // Normalize French thousand-separated digits like "1 000" -> "1000"
    s = s.replace(/\b(\d)\s+(\d{3})\b/g, '$1$2');
    // Convert standalone digits / ordinals returned by SpeechRecognition to French words
    s = s.split(' ').map(tok => FRENCH_NUMBER_MAP[tok] || tok).join(' ');
    // Normalize silent plural -s on French numbers ("quatre vingt" <-> "quatre vingts", "deux cent" <-> "deux cents")
    s = s
      .replace(/\bquatre vingts\b/g, 'quatre vingt')
      .replace(/\bdeux cents\b/g, 'deux cent');
    return s.replace(/\s+/g, ' ').trim();
  }

  function stripLeadingArticle(str) {
    return str.replace(/^(un|une|le|la|les|des|du|de la|de l'|l')\s*/i, '').trim();
  }

  function getSpeakDisplayPhrase(word) {
    if (!word) return '';
    return (word.speech_text || word.french).replace(/\(.*?\)/g, '').split('/')[0].trim();
  }

  function evaluatePronunciation(word, alternatives) {
    const rawForms = buildAcceptedFrenchForms(word.french, word.speech_text || '');
    // Also accept optional parenthetical prepositions/short forms when spoken aloud
    // e.g. "se débarrasser (de)" -> "se débarrasser de", "près (de) / loin (de)" -> "près de", "loin de", "le football (foot)" -> "foot"
    if (word.french && /\((de|à|d'|au|aux|sur|avec|pour|foot)\)/i.test(word.french)) {
      word.french.split('/').forEach(part => {
        const expanded = part.replace(/\((de|à|d'|au|aux|sur|avec|pour)\)/gi, '$1').trim();
        if (expanded) rawForms.push(expanded);
        const shortMatch = part.match(/\((foot)\)/i);
        if (shortMatch) rawForms.push(shortMatch[1]);
      });
    }

    const fullTargets = new Set();
    const coreTargets = new Set();

    rawForms.forEach(form => {
      const norm = normalizeSpokenFrench(form);
      if (norm) {
        fullTargets.add(norm);
        fullTargets.add(norm.replace(/'/g, ' '));
      }
      // Allow optional leading article ONLY for regular dictionary nouns (not confusable pairs)
      if (!word.contrast_hint) {
        const core = stripLeadingArticle(norm);
        if (core && core !== norm && core.length >= 2) {
          coreTargets.add(core);
        }
      }
    });

    const cleanedAlts = (alternatives || []).map(a => ({
      raw: (a || '').trim(),
      norm: normalizeSpokenFrench(a || '')
    })).filter(a => a.norm);

    for (const alt of cleanedAlts) {
      if (fullTargets.has(alt.norm) || fullTargets.has(alt.norm.replace(/'/g, ' '))) {
        return { matched: true, exactArticle: true, heard: alt.raw, bestHeard: cleanedAlts[0]?.raw || alt.raw };
      }
    }

    for (const alt of cleanedAlts) {
      const altCore = stripLeadingArticle(alt.norm);
      if (coreTargets.has(alt.norm) || (altCore && coreTargets.has(altCore))) {
        return { matched: true, exactArticle: false, heard: alt.raw, bestHeard: cleanedAlts[0]?.raw || alt.raw };
      }
    }

    return {
      matched: false,
      exactArticle: false,
      heard: cleanedAlts[0]?.raw || '',
      bestHeard: cleanedAlts[0]?.raw || ''
    };
  }

  function buildPronunciationDiffHtml(targetDisplay, heardRaw) {
    const targetTokens = targetDisplay.trim().split(/\s+/).filter(Boolean);
    const heardTokens = (heardRaw || '').trim().split(/\s+/).filter(Boolean);
    const normTargetSet = new Set(targetTokens.map(t => normalizeSpokenFrench(t)));
    const normHeardSet = new Set(heardTokens.map(t => normalizeSpokenFrench(t)));

    const targetHtml = targetTokens.map(tok => {
      const ok = normHeardSet.has(normalizeSpokenFrench(tok));
      return `<span class="diff-tok ${ok ? 'tok-ok' : 'tok-miss'}">${escapeHtml(tok)}</span>`;
    }).join(' ');

    const heardHtml = heardTokens.map(tok => {
      const ok = normTargetSet.has(normalizeSpokenFrench(tok));
      return `<span class="diff-tok ${ok ? 'tok-ok' : 'tok-wrong'}">${escapeHtml(tok)}</span>`;
    }).join(' ');

    return `
      <div class="speak-diff-col">
        <span class="speak-diff-label">Đáp án chuẩn</span>
        <div class="speak-diff-tokens">${targetHtml}</div>
      </div>
      <div class="speak-diff-col">
        <span class="speak-diff-label">Máy nghe thành</span>
        <div class="speak-diff-tokens">${heardHtml || '<span class="diff-tok tok-wrong">(không rõ)</span>'}</div>
      </div>
    `;
  }

  function analyzeFrenchPhoneticError(targetDisplay, heardRaw) {
    const t = normalizeSpokenFrench(targetDisplay);
    const h = normalizeSpokenFrench(heardRaw);

    if ((t.includes('ils sont') && h.includes('ils ont')) || (t.includes('ils ont') && h.includes('ils sont'))) {
      return '💡 Lỗi nối âm /s/ và /z/: "ils sont" đọc âm /s/ không rung cổ, còn "ils ont" nối âm /z/ có rung cổ họng.';
    }
    if ((/\b(tu|rue|du|vu|dessus|plus|sur|jus)\b/.test(t) || /(^|[^o])u/.test(t)) && /ou/.test(h) && !/ou/.test(t)) {
      return '💡 Lỗi nguyên âm /y/ (u) ➔ /u/ (ou): Khi đọc chữ "u" tiếng Pháp, hãy tròn môi chặt như huýt sáo và đẩy đầu lưỡi ra phía trước (vị trí chữ i).';
    }
    if (/ou/.test(t) && /(^|[^o])u/.test(h) && !/ou/.test(h)) {
      return '💡 Lỗi nguyên âm /u/ (ou) ➔ /y/ (u): Với âm "ou", hãy kéo lưỡi lùi về phía sau và mở sâu khoang miệng hơn.';
    }
    if ((/ss/.test(t) && !/ss/.test(h) && /s/.test(h)) || (/vous avez|les amis|nous avons/.test(t))) {
      return '💡 Chú ý âm /s/ (vô thanh, không rung cổ) và âm /z/ (hữu thanh, rung cổ khi nối âm hoặc chữ "s" đứng giữa 2 nguyên âm).';
    }
    if (/(on|om|an|am|en|em|in|im|ain|ein|un)\b/.test(t)) {
      return '💡 Chú ý nguyên âm mũi (on / an / in): Đẩy luồng hơi vang lên khoang mũi và KHÔNG bật phụ âm "n/m" ở cuối âm tiết.';
    }
    if (/r/.test(t)) {
      return '💡 Gợi ý: Bấm "Nghe lại đối chiếu" để nghe sát nhau Giọng mẫu ➔ Giọng bạn, chú ý âm "r" rung nhẹ ở cuống họng và độ dài nguyên âm.';
    }
    return '💡 Gợi ý: Hãy bấm nút "Nghe lại đối chiếu (Giọng mẫu ➔ Giọng bạn)" để tự nghe độ chênh về khẩu hình, âm cuối và nhịp ngắt.';
  }

  function updateSpeakingCompatBanner() {
    const sp = state.speaking;
    const caps = detectSpeakingCapabilities();
    const banner = document.getElementById('speakCompatBanner');
    const dot = document.getElementById('speakCompatDot');
    const text = document.getElementById('speakCompatText');
    const btnAI = document.getElementById('btnSpeakModeAI');
    const btnShadow = document.getElementById('btnSpeakModeShadow');
    if (!banner || !text) return;

    btnAI?.classList.toggle('active', sp.mode === 'ai');
    btnShadow?.classList.toggle('active', sp.mode === 'shadow');

    if (sp.mode === 'ai') {
      if (caps.hasSpeechRec && caps.isSecure) {
        banner.className = 'speak-compat-banner status-ok';
        if (caps.ios) {
          text.innerHTML = '🎯 <strong>Safari iPhone (fr-FR):</strong> AI bắt lỗi phát âm đã sẵn sàng! Sau khi máy chấm, bạn có thể bấm <em>Ghi giọng mình đối chiếu</em> để nghe Giọng mẫu ➔ Giọng bạn.';
        } else if (caps.hasMediaRecorder) {
          text.innerHTML = '🎯 <strong>AI Nhận diện tiếng Pháp (fr-FR) + Ghi âm đối chiếu sẵn sàng:</strong> 1 lần bấm Micro sẽ vừa chấm lỗi vừa lưu giọng đọc để phát đối chiếu!';
        } else {
          text.innerHTML = '🎯 <strong>AI Nhận diện tiếng Pháp (fr-FR) sẵn sàng.</strong> Bấm Micro và đọc to từ bên dưới.';
        }
      } else {
        // Auto fallback to Shadowing mode gracefully
        sp.mode = 'shadow';
        btnAI?.classList.remove('active');
        btnShadow?.classList.add('active');
        updateSpeakingCompatBanner();
        return;
      }
    } else {
      if (caps.hasMediaRecorder && caps.isSecure) {
        banner.className = 'speak-compat-banner status-shadow';
        text.innerHTML = caps.hasSpeechRec
          ? '🎙️ <strong>Chế độ Ghi âm đối chiếu (Shadowing):</strong> Ghi âm giọng bạn rồi phát nối tiếp <em>Giọng mẫu ➔ Giọng bạn</em> để tự so sánh.'
          : '🎙️ <strong>Tự động chuyển sang Ghi âm đối chiếu (Shadowing):</strong> Trình duyệt hiện tại không mở API nhận diện fr-FR — bạn vẫn ghi âm và so sánh Giọng mẫu ➔ Giọng bạn mượt mà!';
      } else {
        banner.className = 'speak-compat-banner status-warn';
        text.innerHTML = '🔒 <strong>Cần HTTPS để bật Micro trên iPhone/trình duyệt:</strong> Hãy mở app qua <strong>GitHub Pages (HTTPS)</strong> hoặc chạy <code>python mo_tren_iphone.py --https</code>. Hiện bạn vẫn có thể nghe mẫu & tự luyện đọc!';
      }
    }
    if (dot) dot.setAttribute('aria-hidden', 'true');
  }

  function clearRecordedAudio() {
    const sp = state.speaking;
    if (sp.recordedAudioUrl) {
      try { URL.revokeObjectURL(sp.recordedAudioUrl); } catch (e) {}
      sp.recordedAudioUrl = null;
    }
  }

  function stopComparisonPlayback() {
    const sp = state.speaking;
    sp.compareSessionId++;
    sp.isPlayingCompare = false;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (sp.activeAudioEl) {
      try {
        sp.activeAudioEl.pause();
        sp.activeAudioEl.currentTime = 0;
      } catch (e) {}
      sp.activeAudioEl = null;
    }
    const btn = document.getElementById('speakCompareBtn');
    const phase = document.getElementById('speakComparePhase');
    btn?.classList.remove('is-playing');
    if (phase && !phase.classList.contains('hidden')) {
      phase.classList.remove('phase-active');
    }
  }

  function stopMediaStreamTracks() {
    const sp = state.speaking;
    if (sp.mediaStream) {
      sp.mediaStream.getTracks().forEach(track => {
        try { track.stop(); } catch (e) {}
      });
      sp.mediaStream = null;
    }
  }

  function stopRecorderAndGetUrl() {
    const sp = state.speaking;
    return new Promise((resolve) => {
      if (!sp.mediaRecorder || sp.mediaRecorder.state === 'inactive') {
        sp.isRecording = false;
        stopMediaStreamTracks();
        resolve(sp.recordedAudioUrl);
        return;
      }
      const recorder = sp.mediaRecorder;
      let done = false;
      const finish = (url) => {
        if (done) return;
        done = true;
        sp.isRecording = false;
        sp.mediaRecorder = null;
        stopMediaStreamTracks();
        resolve(url);
      };

      const safetyTimer = setTimeout(() => finish(sp.recordedAudioUrl), 1200);
      recorder.onstop = () => {
        clearTimeout(safetyTimer);
        try {
          if (sp.audioChunks.length > 0) {
            clearRecordedAudio();
            const mimeType = recorder.mimeType || 'audio/webm';
            const blob = new Blob(sp.audioChunks, { type: mimeType });
            sp.audioChunks = [];
            if (blob.size > 0) {
              sp.recordedAudioUrl = URL.createObjectURL(blob);
            }
          }
        } catch (e) {}
        finish(sp.recordedAudioUrl);
      };

      try {
        recorder.stop();
      } catch (e) {
        clearTimeout(safetyTimer);
        finish(sp.recordedAudioUrl);
      }
    });
  }

  function stopSpeakingActivity() {
    const sp = state.speaking;
    clearTimeout(sp.autoNextTimer);
    sp.autoNextTimer = null;
    stopComparisonPlayback();

    if (sp.recognition) {
      try { sp.recognition.abort(); } catch (e) {}
      sp.recognition = null;
    }
    sp.isListening = false;
    sp.isQuickRecordMode = false;

    if (sp.mediaRecorder && sp.mediaRecorder.state !== 'inactive') {
      try { sp.mediaRecorder.stop(); } catch (e) {}
    }
    sp.mediaRecorder = null;
    sp.isRecording = false;
    stopMediaStreamTracks();
    setMicVisualState(false);
  }

  function setMicVisualState(active, statusMsg = null) {
    const btn = document.getElementById('speakMicBtn');
    const icon = document.getElementById('speakMicIcon');
    const waves = document.getElementById('speakWaveBars');
    const status = document.getElementById('speakLiveStatus');

    btn?.classList.toggle('is-listening', active);
    waves?.classList.toggle('is-active', active);
    if (icon) icon.textContent = active ? '⏹️' : '🎤';
    if (status && statusMsg !== null) {
      status.textContent = statusMsg;
    }
  }

  async function startAudioRecorderSafe() {
    const sp = state.speaking;
    const caps = detectSpeakingCapabilities();
    if (!caps.hasMediaRecorder || !caps.isSecure) return false;

    try {
      stopMediaStreamTracks();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      sp.mediaStream = stream;
      sp.audioChunks = [];

      const candidateTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      let chosenType = '';
      if (typeof MediaRecorder.isTypeSupported === 'function') {
        chosenType = candidateTypes.find(t => MediaRecorder.isTypeSupported(t)) || '';
      }

      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          sp.audioChunks.push(ev.data);
        }
      };

      sp.mediaRecorder = recorder;
      sp.isRecording = true;
      recorder.start();
      return true;
    } catch (err) {
      sp.isRecording = false;
      stopMediaStreamTracks();
      return false;
    }
  }

  function playComparisonSequence() {
    const sp = state.speaking;
    const current = sp.items[sp.currentIndex];
    if (!current) return;

    stopComparisonPlayback();
    const sessionId = sp.compareSessionId;
    const targetPhrase = getSpeakDisplayPhrase(current);
    const btn = document.getElementById('speakCompareBtn');
    const phase = document.getElementById('speakComparePhase');

    sp.isPlayingCompare = true;
    btn?.classList.add('is-playing');
    if (phase) {
      phase.classList.remove('hidden');
      phase.classList.add('phase-active');
      phase.innerHTML = '🔊 <strong>Bước 1/2:</strong> Đang phát giọng bản xứ mẫu...';
    }

    speakFrenchWithCallback(targetPhrase, 0.95, () => {
      if (sp.compareSessionId !== sessionId) return;

      if (!sp.recordedAudioUrl) {
        sp.isPlayingCompare = false;
        btn?.classList.remove('is-playing');
        if (phase) {
          phase.classList.remove('phase-active');
          phase.innerHTML = '💡 Chưa có đoạn ghi âm giọng bạn — hãy bấm <strong>🎙️ Ghi giọng mình đối chiếu</strong> để nghe nối tiếp Giọng mẫu ➔ Giọng bạn!';
        }
        return;
      }

      setTimeout(() => {
        if (sp.compareSessionId !== sessionId) return;
        if (phase) {
          phase.innerHTML = '🎤 <strong>Bước 2/2:</strong> Đang phát đoạn ghi âm giọng của bạn...';
        }
        const audio = new Audio(sp.recordedAudioUrl);
        sp.activeAudioEl = audio;
        const doneUserAudio = () => {
          if (sp.compareSessionId !== sessionId) return;
          sp.isPlayingCompare = false;
          sp.activeAudioEl = null;
          btn?.classList.remove('is-playing');
          if (phase) {
            phase.classList.remove('phase-active');
            phase.innerHTML = '✅ Đã phát xong đối chiếu (<strong>Giọng mẫu ➔ Giọng bạn</strong>). Bấm lại để nghe kỹ sự khác biệt!';
          }
        };
        audio.onended = doneUserAudio;
        audio.onerror = () => {
          if (sp.compareSessionId !== sessionId) return;
          doneUserAudio();
          showToast('Không thể phát lại đoạn ghi âm trên trình duyệt này.', '⚠️');
        };
        audio.play().catch(() => {
          if (sp.compareSessionId !== sessionId) return;
          sp.isPlayingCompare = false;
          btn?.classList.remove('is-playing');
          if (phase) {
            phase.classList.remove('phase-active');
            phase.innerHTML = '▶️ Bấm nút <strong>Nghe lại đối chiếu</strong> để phát giọng bạn (trình duyệt cần thao tác chạm trực tiếp).';
          }
        });
      }, 450);
    });
  }

  function playUserRecordingOnly() {
    const sp = state.speaking;
    if (!sp.recordedAudioUrl) {
      showToast('Chưa có bản ghi âm giọng của bạn cho từ này.', '🎙️');
      return;
    }
    stopComparisonPlayback();
    const audio = new Audio(sp.recordedAudioUrl);
    sp.activeAudioEl = audio;
    const phase = document.getElementById('speakComparePhase');
    if (phase) {
      phase.classList.remove('hidden');
      phase.classList.add('phase-active');
      phase.innerHTML = '▶️ Đang phát lại đoạn ghi âm giọng của bạn...';
    }
    audio.onended = () => {
      sp.activeAudioEl = null;
      if (phase) {
        phase.classList.remove('phase-active');
        phase.innerHTML = '✅ Đã phát xong giọng của bạn.';
      }
    };
    audio.play().catch(() => showToast('Không thể phát đoạn ghi âm.', '⚠️'));
  }

  function updateCompareDeckVisibility() {
    const sp = state.speaking;
    const caps = detectSpeakingCapabilities();
    const compareDeck = document.getElementById('speakCompareDeck');
    const compareBtn = document.getElementById('speakCompareBtn');
    const playUserBtn = document.getElementById('speakPlayUserBtn');
    const recordCompareBtn = document.getElementById('speakRecordCompareBtn');

    if (!compareDeck) return;
    compareDeck.classList.remove('hidden');

    if (sp.recordedAudioUrl) {
      compareBtn?.classList.remove('hidden');
      playUserBtn?.classList.remove('hidden');
      recordCompareBtn?.classList.add('hidden');
    } else {
      compareBtn?.classList.add('hidden');
      playUserBtn?.classList.add('hidden');
      if (caps.hasMediaRecorder && caps.isSecure) {
        recordCompareBtn?.classList.remove('hidden');
      } else {
        recordCompareBtn?.classList.add('hidden');
      }
    }
  }

  function updateSpeakingCounters() {
    const sp = state.speaking;
    const cEl = document.getElementById('speakCorrectCount');
    const rEl = document.getElementById('speakRetryCount');
    const qBadge = document.getElementById('speakQueueBadge');
    const qCount = document.getElementById('speakQueueCount');
    if (cEl) cEl.textContent = sp.correctCount;
    if (rEl) rEl.textContent = sp.retryCount;
    if (qBadge && qCount) {
      if (sp.mistakeQueue.length > 0) {
        qBadge.classList.remove('hidden');
        qCount.textContent = sp.mistakeQueue.length;
      } else {
        qBadge.classList.add('hidden');
      }
    }
  }

  function renderSpeakingCard() {
    const sp = state.speaking;
    stopSpeakingActivity();
    clearRecordedAudio();

    if (!sp.items || sp.items.length === 0) return;
    const current = sp.items[sp.currentIndex];
    const displayPhrase = getSpeakDisplayPhrase(current);

    document.getElementById('speakCategory').textContent = current.category_id
      ? `${current.category_id}. ${current.subcategory || 'Từ vựng'}`
      : `🎯 ${current.subcategory || 'Luyện phát âm'}`;
    document.getElementById('speakPos').textContent = current.pos_label || 'Phát âm';
    document.getElementById('speakCounter').textContent = `${sp.currentIndex + 1} / ${sp.items.length}`;

    document.getElementById('speakTargetWord').textContent = displayPhrase;
    document.getElementById('speakMeaning').textContent = current.vietnamese;

    const hintEl = document.getElementById('speakContrastHint');
    if (hintEl) {
      if (current.contrast_hint) {
        hintEl.textContent = `💡 ${current.contrast_hint}`;
        hintEl.classList.remove('hidden');
      } else {
        hintEl.classList.add('hidden');
      }
    }

    const srcBtn = document.getElementById('speakSourceToggleBtn');
    if (srcBtn) {
      srcBtn.textContent = sp.sourceMode === 'confusable' ? '📚 Về từ vựng' : '🎯 Cặp dễ nhầm';
      srcBtn.classList.toggle('is-active-pill', sp.sourceMode === 'confusable');
    }

    // Reset live & result UI
    const interimEl = document.getElementById('speakInterimText');
    if (interimEl) {
      interimEl.textContent = '';
      interimEl.classList.add('hidden');
    }
    const resultCard = document.getElementById('speakResultCard');
    if (resultCard) resultCard.className = 'speak-result-card hidden';

    const shadowActions = document.getElementById('speakShadowActions');
    shadowActions?.classList.add('hidden');
    const phase = document.getElementById('speakComparePhase');
    phase?.classList.add('hidden');

    setMicVisualState(
      false,
      sp.mode === 'ai'
        ? 'Bấm Micro và đọc to từ tiếng Pháp ở trên'
        : 'Bấm Micro để ghi âm giọng đọc của bạn (bấm lần nữa để dừng)'
    );

    updateSpeakingCompatBanner();
    updateSpeakingCounters();
  }

  function initSpeaking(customWord = null) {
    const sp = state.speaking;
    const caps = detectSpeakingCapabilities();

    // Auto-select compatible mode so app never breaks
    if (!caps.hasSpeechRec || !caps.isSecure) {
      sp.mode = 'shadow';
    } else if (!sp.mode) {
      sp.mode = 'ai';
    }

    if (customWord) {
      sp.sourceMode = 'topic';
      const list = getFilteredVocab();
      sp.items = list.length > 0 ? [...list] : [...allVocab];
      const idx = sp.items.findIndex(w => w.id === customWord.id);
      if (idx >= 0) {
        sp.currentIndex = idx;
      } else {
        sp.items.unshift(customWord);
        sp.currentIndex = 0;
      }
    } else if (sp.sourceMode === 'confusable') {
      sp.items = [...CONFUSABLE_PRONUNCIATION_PAIRS];
      sp.currentIndex = 0;
    } else {
      const list = getFilteredVocab();
      sp.items = list.length > 0 ? [...list] : [...allVocab];
      sp.currentIndex = 0;
    }

    sp.mistakeQueue = [];
    renderSpeakingCard();
  }

  function openWordInSpeaking(word) {
    state.currentTab = 'speaking';
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === 'speaking');
    });
    document.querySelectorAll('.tab-content').forEach(view => {
      view.classList.remove('active');
    });
    document.getElementById('viewSpeaking')?.classList.add('active');
    initSpeaking(word);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function nextSpeakingWord() {
    const sp = state.speaking;
    clearTimeout(sp.autoNextTimer);
    if (sp.currentIndex + 1 < sp.items.length) {
      sp.currentIndex++;
    } else if (sp.mistakeQueue.length > 0) {
      showToast(`Ôn lại ${sp.mistakeQueue.length} từ cần sửa phát âm!`, '🔁');
      sp.items = [...sp.mistakeQueue];
      sp.mistakeQueue = [];
      sp.currentIndex = 0;
    } else {
      showToast('Tuyệt vời! Bạn đã luyện hết danh sách phát âm này!', '🎉');
      sp.currentIndex = 0;
    }
    renderSpeakingCard();
  }

  function prevSpeakingWord() {
    const sp = state.speaking;
    clearTimeout(sp.autoNextTimer);
    sp.currentIndex = (sp.currentIndex - 1 + sp.items.length) % sp.items.length;
    renderSpeakingCard();
  }

  async function showSpeakingAIResult(alternatives) {
    const sp = state.speaking;
    const current = sp.items[sp.currentIndex];
    if (!current) return;

    // Wait briefly for MediaRecorder blob to finalize (on desktop/Android parallel capture)
    await stopRecorderAndGetUrl();

    const targetDisplay = getSpeakDisplayPhrase(current);
    const evalRes = evaluatePronunciation(current, alternatives);
    sp.lastTranscript = evalRes.bestHeard;
    sp.lastAlternatives = alternatives;

    const resultCard = document.getElementById('speakResultCard');
    const resultHeader = document.getElementById('speakResultHeader');
    const heardBox = document.getElementById('speakHeardBox');
    const diffGrid = document.getElementById('speakDiffGrid');
    const tipBox = document.getElementById('speakPhoneticTip');
    const shadowActions = document.getElementById('speakShadowActions');
    const phase = document.getElementById('speakComparePhase');

    shadowActions?.classList.add('hidden');
    phase?.classList.add('hidden');
    resultCard.classList.remove('hidden');

    if (evalRes.matched) {
      resultCard.className = 'speak-result-card is-correct';
      resultHeader.innerHTML = evalRes.exactArticle
        ? `✅ <strong>Phát âm chuẩn xác!</strong> (+15 XP)`
        : `✅ <strong>Đọc chuẩn từ gốc!</strong> <span class="speak-sub-note">(Thử đọc kèm mạo từ nữa nhé • +12 XP)</span>`;

      heardBox.className = 'speak-heard-box is-correct';
      heardBox.innerHTML = `Máy nghe rõ: <strong>"${escapeHtml(evalRes.heard)}"</strong>`;
      heardBox.classList.remove('hidden');

      diffGrid.classList.add('hidden');
      tipBox.classList.add('hidden');

      sp.correctCount++;
      sp.mistakeQueue = sp.mistakeQueue.filter(w => w.id !== current.id);
      if (current.id && !current.id.startsWith('pron_')) {
        updateLeitner(current.id, true);
      }
      addXp(evalRes.exactArticle ? 15 : 12);
      playSuccessSound();
      updateSpeakingCounters();
      updateCompareDeckVisibility();

      setMicVisualState(false, '🎉 Đọc chuẩn! Bấm "Từ tiếp" hoặc Micro để luyện tiếp');

      if (sp.autoNextOnCorrect) {
        clearTimeout(sp.autoNextTimer);
        sp.autoNextTimer = setTimeout(() => {
          if (state.currentTab === 'speaking' && !sp.isPlayingCompare && !sp.isListening) {
            nextSpeakingWord();
          }
        }, 1700);
      }
    } else {
      resultCard.className = 'speak-result-card is-wrong';
      resultHeader.innerHTML = `❌ <strong>Phát âm chưa khớp — Hãy chỉnh khẩu hình và đọc lại!</strong>`;

      heardBox.className = 'speak-heard-box is-wrong';
      heardBox.innerHTML = `Máy nghe thành: <strong>"${escapeHtml(evalRes.bestHeard || 'không nhận diện được')}"</strong>`;
      heardBox.classList.remove('hidden');

      diffGrid.innerHTML = buildPronunciationDiffHtml(targetDisplay, evalRes.bestHeard);
      diffGrid.classList.remove('hidden');

      tipBox.textContent = analyzeFrenchPhoneticError(targetDisplay, evalRes.bestHeard);
      tipBox.classList.remove('hidden');

      sp.retryCount++;
      if (!sp.mistakeQueue.some(w => w.id === current.id)) {
        sp.mistakeQueue.push(current);
      }
      if (current.id && !current.id.startsWith('pron_')) {
        updateLeitner(current.id, false);
      }
      playWrongSound();
      updateSpeakingCounters();
      updateCompareDeckVisibility();

      setMicVisualState(false, '🔴 Máy phát hiện lỗi phát âm — Nghe đối chiếu hoặc bấm Micro đọc lại');

      // Auto-play comparison sequence (Giọng mẫu -> Giọng bạn) if enabled and recorded audio exists
      if (sp.autoCompareOnWrong && sp.recordedAudioUrl) {
        setTimeout(() => {
          if (state.currentTab === 'speaking' && !sp.isListening) {
            playComparisonSequence();
          }
        }, 380);
      }
    }
  }

  async function showShadowingResult() {
    const sp = state.speaking;
    await stopRecorderAndGetUrl();

    const resultCard = document.getElementById('speakResultCard');
    const resultHeader = document.getElementById('speakResultHeader');
    const heardBox = document.getElementById('speakHeardBox');
    const diffGrid = document.getElementById('speakDiffGrid');
    const tipBox = document.getElementById('speakPhoneticTip');
    const shadowActions = document.getElementById('speakShadowActions');

    if (!sp.isQuickRecordMode) {
      resultCard.className = 'speak-result-card is-shadow';
      resultHeader.innerHTML = `🎙️ <strong>Đã lưu bản ghi âm của bạn!</strong> Nghe đối chiếu <em>Giọng mẫu ➔ Giọng bạn</em> rồi tự chấm:`;
      heardBox.classList.add('hidden');
      diffGrid.classList.add('hidden');
      tipBox.classList.add('hidden');
      shadowActions?.classList.remove('hidden');
    }

    sp.isQuickRecordMode = false;
    updateCompareDeckVisibility();
    setMicVisualState(false, 'Bấm Micro để ghi âm lại hoặc nghe đối chiếu bên dưới');

    if (sp.recordedAudioUrl) {
      playComparisonSequence();
    }
  }

  async function startSpeakingAIRecognition() {
    const sp = state.speaking;
    const SpeechRecCtor = getSpeechRecognitionCtor();
    const caps = detectSpeakingCapabilities();

    if (!SpeechRecCtor || !caps.isSecure) {
      sp.mode = 'shadow';
      updateSpeakingCompatBanner();
      showToast('Chuyển tự động sang chế độ Ghi âm đối chiếu (Shadowing).', '🎙️');
      startSpeakingShadowRecording(false);
      return;
    }

    stopComparisonPlayback();
    clearTimeout(sp.autoNextTimer);
    clearRecordedAudio();

    // On Desktop / Android, record user's voice in parallel for instant "Giọng mẫu -> Giọng bạn" replay!
    // On iOS Safari, avoid parallel getUserMedia + webkitSpeechRecognition audio-session conflict.
    let recordingParallel = false;
    if (!caps.ios && caps.hasMediaRecorder) {
      recordingParallel = await startAudioRecorderSafe();
    }

    const recognition = new SpeechRecCtor();
    recognition.lang = 'fr-FR';
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.continuous = false;

    sp.recognition = recognition;
    sp.isListening = true;

    const interimEl = document.getElementById('speakInterimText');
    if (interimEl) {
      interimEl.textContent = '';
      interimEl.classList.add('hidden');
    }

    setMicVisualState(
      true,
      recordingParallel
        ? '🔴 Đang nghe (fr-FR) & ghi âm đối chiếu... Hãy đọc to!'
        : '🔴 Đang nghe tiếng Pháp (fr-FR)... Hãy đọc to!'
    );

    let gotResult = false;
    let finalAlternatives = [];
    let lastInterimText = '';

    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      if (!result) return;

      const topText = result[0]?.transcript || '';
      lastInterimText = topText;
      if (interimEl && topText) {
        interimEl.textContent = `“${topText}”`;
        interimEl.classList.remove('hidden');
      }

      if (result.isFinal) {
        gotResult = true;
        finalAlternatives = [];
        for (let i = 0; i < result.length; i++) {
          if (result[i]?.transcript) finalAlternatives.push(result[i].transcript);
        }
      }
    };

    recognition.onerror = async (event) => {
      sp.isListening = false;
      sp.recognition = null;
      await stopRecorderAndGetUrl();
      setMicVisualState(false);

      const err = event.error;
      if (err === 'no-speech') {
        setMicVisualState(false, '🔇 Không nghe thấy giọng nói — Bấm Micro và đọc gần hơn nhé!');
        showToast('Không nghe thấy giọng nói, hãy thử lại.', '🎤');
      } else if (err === 'aborted') {
        // Stopped manually by user
      } else if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
        sp.mode = 'shadow';
        updateSpeakingCompatBanner();
        setMicVisualState(false, '⚠️ Trình duyệt chặn nhận diện AI — Đã chuyển sang chế độ Ghi âm đối chiếu.');
        showToast('Chuyển sang chế độ Ghi âm đối chiếu (Shadowing) để tránh lỗi.', '🎙️');
      } else if (err === 'network') {
        sp.mode = 'shadow';
        updateSpeakingCompatBanner();
        setMicVisualState(false, '🌐 Bộ nhận diện cần mạng — Đã chuyển sang chế độ Ghi âm đối chiếu offline!');
        showToast('Không kết nối được máy chủ nhận diện — Đã bật chế độ Shadowing offline!', '🎙️');
      } else {
        setMicVisualState(false, '⚠️ Không nhận diện được, bấm Micro thử lại hoặc chuyển sang chế độ Đối chiếu.');
      }
    };

    recognition.onend = async () => {
      const wasListening = sp.isListening;
      sp.isListening = false;
      sp.recognition = null;

      if (gotResult && finalAlternatives.length > 0) {
        await showSpeakingAIResult(finalAlternatives);
      } else if (lastInterimText) {
        await showSpeakingAIResult([lastInterimText]);
      } else {
        await stopRecorderAndGetUrl();
        if (wasListening) {
          setMicVisualState(false, 'Bấm Micro và đọc to từ tiếng Pháp ở trên');
        }
      }
    };

    try {
      recognition.start();
    } catch (e) {
      sp.isListening = false;
      sp.recognition = null;
      await stopRecorderAndGetUrl();
      sp.mode = 'shadow';
      updateSpeakingCompatBanner();
      setMicVisualState(false, 'Đã chuyển sang chế độ Ghi âm đối chiếu (Shadowing).');
    }
  }

  async function startSpeakingShadowRecording(isQuickCompare = false) {
    const sp = state.speaking;
    const caps = detectSpeakingCapabilities();

    if (!caps.hasMediaRecorder || !caps.isSecure) {
      showToast('Cần mở qua HTTPS (GitHub Pages hoặc mo_tren_iphone.py --https) để ghi âm Micro.', '🔒');
      const current = sp.items[sp.currentIndex];
      if (current) speakFrench(getSpeakDisplayPhrase(current));
      return;
    }

    stopComparisonPlayback();
    clearTimeout(sp.autoNextTimer);
    sp.isQuickRecordMode = isQuickCompare;

    const started = await startAudioRecorderSafe();
    if (!started) {
      sp.isQuickRecordMode = false;
      showToast('Không thể mở Micro. Hãy kiểm tra quyền Micro trong trình duyệt.', '⚠️');
      return;
    }

    setMicVisualState(true, '🔴 Đang ghi âm giọng bạn... Đọc xong bấm nút ⏹️ để nghe đối chiếu!');
  }

  async function toggleSpeakingMic() {
    const sp = state.speaking;

    // If currently listening or recording -> stop cleanly and process result
    if (sp.isListening && sp.recognition) {
      try { sp.recognition.stop(); } catch (e) { stopSpeakingActivity(); }
      return;
    }

    if (sp.isRecording && sp.mediaRecorder && sp.mediaRecorder.state !== 'inactive') {
      await showShadowingResult();
      return;
    }

    if (sp.mode === 'ai') {
      await startSpeakingAIRecognition();
    } else {
      await startSpeakingShadowRecording(false);
    }
  }

  function initSpeakingEvents() {
    document.getElementById('speakMicBtn')?.addEventListener('click', toggleSpeakingMic);

    document.getElementById('btnSpeakModeAI')?.addEventListener('click', () => {
      const caps = detectSpeakingCapabilities();
      if (!caps.hasSpeechRec || !caps.isSecure) {
        showToast('Trình duyệt hiện tại chưa hỗ trợ SpeechRecognition fr-FR (hoặc chưa chạy HTTPS). Đang dùng Ghi âm đối chiếu.', '🎙️');
        return;
      }
      stopSpeakingActivity();
      state.speaking.mode = 'ai';
      updateSpeakingCompatBanner();
      setMicVisualState(false, 'Bấm Micro và đọc to từ tiếng Pháp ở trên');
      showToast('Đã bật chế độ AI Bắt lỗi phát âm (fr-FR)!', '🎯');
    });

    document.getElementById('btnSpeakModeShadow')?.addEventListener('click', () => {
      stopSpeakingActivity();
      state.speaking.mode = 'shadow';
      updateSpeakingCompatBanner();
      setMicVisualState(false, 'Bấm Micro để ghi âm giọng đọc của bạn (bấm lần nữa để dừng)');
      showToast('Đã chuyển sang chế độ Ghi âm đối chiếu (Shadowing)!', '🎙️');
    });

    document.getElementById('speakSourceToggleBtn')?.addEventListener('click', () => {
      state.speaking.sourceMode = state.speaking.sourceMode === 'confusable' ? 'topic' : 'confusable';
      initSpeaking();
      showToast(
        state.speaking.sourceMode === 'confusable'
          ? 'Đã bật bộ 18 cặp âm dễ nhầm (tu/tout, ils sont/ils ont...)'
          : 'Đã chuyển về bộ từ vựng theo chủ đề!',
        '🎯'
      );
    });

    document.getElementById('speakShuffleBtn')?.addEventListener('click', () => {
      state.speaking.items.sort(() => Math.random() - 0.5);
      state.speaking.currentIndex = 0;
      renderSpeakingCard();
      showToast(`Đã xáo trộn ${state.speaking.items.length} từ luyện phát âm!`, '🔀');
    });

    document.getElementById('speakModelBtn')?.addEventListener('click', () => {
      const current = state.speaking.items[state.speaking.currentIndex];
      if (current) speakFrench(getSpeakDisplayPhrase(current), 1.0);
    });

    document.getElementById('speakModelSlowBtn')?.addEventListener('click', () => {
      const current = state.speaking.items[state.speaking.currentIndex];
      if (current) speakFrench(getSpeakDisplayPhrase(current), 0.6);
    });

    document.getElementById('speakCompareBtn')?.addEventListener('click', () => {
      clearTimeout(state.speaking.autoNextTimer);
      playComparisonSequence();
    });

    document.getElementById('speakPlayModelAgainBtn')?.addEventListener('click', () => {
      clearTimeout(state.speaking.autoNextTimer);
      stopComparisonPlayback();
      const current = state.speaking.items[state.speaking.currentIndex];
      if (current) speakFrench(getSpeakDisplayPhrase(current), 0.95);
    });

    document.getElementById('speakPlayUserBtn')?.addEventListener('click', () => {
      clearTimeout(state.speaking.autoNextTimer);
      playUserRecordingOnly();
    });

    document.getElementById('speakRecordCompareBtn')?.addEventListener('click', async () => {
      if (state.speaking.isRecording) {
        await showShadowingResult();
      } else {
        await startSpeakingShadowRecording(true);
      }
    });

    document.getElementById('speakShadowPassBtn')?.addEventListener('click', () => {
      const sp = state.speaking;
      const current = sp.items[sp.currentIndex];
      sp.correctCount++;
      if (current && current.id && !current.id.startsWith('pron_')) {
        updateLeitner(current.id, true);
      }
      addXp(10);
      playSuccessSound();
      nextSpeakingWord();
    });

    document.getElementById('speakShadowRetryBtn')?.addEventListener('click', () => {
      const sp = state.speaking;
      const current = sp.items[sp.currentIndex];
      sp.retryCount++;
      if (current && !sp.mistakeQueue.some(w => w.id === current.id)) {
        sp.mistakeQueue.push(current);
      }
      updateSpeakingCounters();
      startSpeakingShadowRecording(false);
    });

    document.getElementById('chkSpeakAutoCompare')?.addEventListener('change', (e) => {
      state.speaking.autoCompareOnWrong = e.target.checked;
    });

    document.getElementById('chkSpeakAutoNext')?.addEventListener('change', (e) => {
      state.speaking.autoNextOnCorrect = e.target.checked;
    });

    document.getElementById('speakNextBtn')?.addEventListener('click', nextSpeakingWord);
    document.getElementById('speakPrevBtn')?.addEventListener('click', prevSpeakingWord);

    // Desktop keyboard shortcuts when on Speaking tab
    window.addEventListener('keydown', (e) => {
      if (state.currentTab !== 'speaking') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        toggleSpeakingMic();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        playComparisonSequence();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        const current = state.speaking.items[state.speaking.currentIndex];
        if (current) speakFrench(getSpeakDisplayPhrase(current), 1.0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextSpeakingWord();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevSpeakingWord();
      }
    });
  }

  // --- APP BOOTSTRAP ---
  function initApp() {
    loadProgress();
    initThemeAndAudio();
    initTopicSelector();
    updateSummaryBadges();
    updateXpDisplay();

    // Nav Ribbon Tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // Mini-game pills
    document.querySelectorAll('.game-pill-btn').forEach(btn => {
      btn.addEventListener('click', () => switchGameSubView(btn.dataset.game));
    });

    // Submodules inits
    initDashboardQuickButtons();
    initFlashcardEvents();
    initQuizEvents();
    initListeningEvents();
    initTypingEvents();
    initSpeakingEvents();
    initSprintEvents();
    initScrambleEvents();
    initMatchingEvents();
    initExplorerEvents();
    initPrintModal();

    // Default view: Zen Typing & Dictée cockpit
    switchTab('typing');

    // Register PWA Service Worker when served over HTTP/HTTPS (for iOS/Android Offline App)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

})();
