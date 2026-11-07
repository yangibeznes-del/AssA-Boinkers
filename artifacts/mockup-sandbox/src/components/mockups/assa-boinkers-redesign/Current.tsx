import { useEffect, useState } from 'react';
import {
  ArrowUpRight, Check, CircleHelp, Coins, Gift, House, Medal,
  RotateCw, ShieldCheck, Sparkles, Target, Users, UserRound, Zap,
} from 'lucide-react';
import './_group.css';

type DemoTask = {
  key: string;
  title: string;
  description: string;
  reward: number;
  active: boolean;
  claimed: boolean;
  complete: boolean;
};

type DemoGameState = {
  firstName: string;
  lastName: string;
  username: string;
  telegramId: string;
  coins: number;
  spins: number;
  streak: number;
  level: number;
  experience: number;
  spinCost: number;
  dailyBonusReward: number;
  bonusAvailable: boolean;
  nextDailyBonusAt: string | null;
  referralCount: number;
  tasks: DemoTask[];
};

const fmt = (value: number) => value.toLocaleString('ru-RU');
const referralLink = 'https://t.me/assaboinkers_bot?start=ref_ivanov';

const initialState: DemoGameState = {
  firstName: 'Александр',
  lastName: 'Иванов',
  username: 'alex_ivanov',
  telegramId: '482917365',
  coins: 12840,
  spins: 37,
  streak: 6,
  level: 8,
  experience: 3870,
  spinCost: 100,
  dailyBonusReward: 300,
  bonusAvailable: true,
  nextDailyBonusAt: null,
  referralCount: 4,
  tasks: [
    { key: 'first_spin', title: 'Сделай первое вращение', description: 'Попробуй удачу на игровом барабане', reward: 150, active: true, claimed: true, complete: true },
    { key: 'daily_spin', title: 'Сделай 5 вращений', description: 'Продолжай игру и приближайся к новому уровню', reward: 250, active: true, claimed: false, complete: true },
    { key: 'invite_friend', title: 'Пригласи друга', description: 'Поделись игрой с друзьями', reward: 500, active: true, claimed: false, complete: false },
  ],
};

export function Current() {
  const [state, setState] = useState<DemoGameState>(initialState);
  const [notice, setNotice] = useState('');
  const [spinResult, setSpinResult] = useState('');
  const [activeSection, setActiveSection] = useState('game');
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const name = [state.firstName, state.lastName].filter(Boolean).join(' ') || 'Игрок';
  const levelProgress = state.experience % 500;
  const progressPercent = Math.max(0, Math.min(100, levelProgress / 5));
  const availableTasks = state.tasks.filter((task) => task.active && !task.claimed).length;

  const goTo = (section: string) => {
    setActiveSection(section);
    document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSpin = () => {
    if (spinning || state.coins < state.spinCost) return;
    setSpinning(true);
    setSpinResult('');
    const coinsWon = state.spins % 2 === 0 ? 250 : 0;
    window.setTimeout(() => {
      setState((current) => ({
        ...current,
        coins: current.coins - current.spinCost + coinsWon,
        spins: current.spins + 1,
        experience: current.experience + 35,
        level: Math.floor((current.experience + 35) / 500) + 1,
      }));
      setSpinResult(coinsWon > 0 ? `Выпало ${fmt(coinsWon)} монет` : 'В этот раз без выигрыша. Следующий может быть удачнее');
      setNotice(coinsWon > 0 ? `Вы выиграли ${fmt(coinsWon)} монет` : 'Попробуйте ещё раз — удача рядом');
      setSpinning(false);
    }, 850);
  };

  const handleBonus = () => {
    if (!state.bonusAvailable) return;
    setState((current) => ({
      ...current,
      coins: current.coins + current.dailyBonusReward,
      streak: current.streak + 1,
      bonusAvailable: false,
      nextDailyBonusAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }));
    setNotice(`Ежедневный бонус: +${fmt(state.dailyBonusReward)} монет`);
  };

  const handleTask = (key: string) => {
    const task = state.tasks.find((item) => item.key === key);
    if (!task || task.claimed || !task.complete) return;
    setState((current) => ({
      ...current,
      coins: current.coins + task.reward,
      tasks: current.tasks.map((item) => item.key === key ? { ...item, claimed: true } : item),
    }));
    setNotice(`Награда зачислена: +${fmt(task.reward)} монет`);
  };

  const handleInvite = () => {
    setNotice('Ссылка приглашения скопирована для демо');
  };
  const remainingText = '';

  return (
    <main className="game-shell">
      {notice && <div className="toast-message" role="status" data-testid="status-feedback">{notice}</div>}
      <div className="game-wrap">
        <header className="topbar">
          <div className="brand" data-testid="text-game-title"><span className="brand-mark"><Sparkles size={19} /></span>AssA Boinkers</div>
          <div className="topbar-actions">
            <button className="user-chip" onClick={() => goTo('profile')} data-testid="button-open-profile" aria-label="Открыть профиль">
              <span className="user-avatar">{name[0]?.toUpperCase() || 'И'}</span><span data-testid="text-player-name">{name}</span><ArrowUpRight size={14} />
            </button>
          </div>
        </header>

        <section className="panel balance-panel" aria-label="Баланс и статистика">
          <div><div className="eyebrow">Твой баланс</div><div className="balance-value" data-testid="text-coin-balance">{fmt(state.coins)} <span className="balance-unit">монет</span></div></div>
          <div className="mini-stats">
            <div className="stat-chip"><span className="eyebrow">Вращения</span><strong data-testid="text-spin-count">{state.spins}</strong></div>
            <div className="stat-chip"><span className="eyebrow">Серия</span><strong data-testid="text-streak">{state.streak} дн.</strong></div>
          </div>
        </section>
        <div className="game-grid" id="game">
          <section className="panel game-area">
            <div className="eyebrow">Крутить — значит расти</div><h1 className="game-title">Поймай свой буст</h1>
            <p className="game-subtitle">Каждое вращение приближает к следующему уровню</p>
            <div className={`reel ${spinning ? 'spinning' : ''}`} aria-label={spinning ? 'Вращение барабанов' : 'Барабаны игры'} data-testid="display-game-reels"><div className="reel-cell"><Coins size={31} /></div><div className="reel-cell"><Zap size={33} /></div><div className="reel-cell"><Medal size={32} /></div></div>
            <button className="spin-button" onClick={handleSpin} disabled={spinning || state.coins < state.spinCost} data-testid="button-spin">
              {spinning ? 'Крутим барабаны…' : <><RotateCw size={17} style={{ verticalAlign: '-3px', marginRight: 8 }} />КРУТИТЬ</>}
            </button>
            <div className="spin-cost" data-testid="text-spin-cost">Стоимость вращения: <b>{fmt(state.spinCost)} монет</b></div>
            <div className="result-note" aria-live="polite" data-testid="text-spin-result">{spinning ? 'Барабаны уже в движении' : spinResult || 'Твой следующий ход может всё изменить'}</div>
          </section>
          <aside className="side-column">
            <section className="panel level-card" aria-label="Прогресс уровня">
              <div className="level-head"><div><div className="eyebrow">Текущий ранг</div><div className="level-name">Уровень <span data-testid="text-player-level">{state.level}</span></div></div><div className="level-badge"><Medal size={23} /></div></div>
              <p data-testid="text-level-xp">{fmt(levelProgress)} / 500 XP до нового уровня</p>
              <div className="progress-track" role="progressbar" aria-label="Прогресс уровня" aria-valuenow={levelProgress} aria-valuemin={0} aria-valuemax={500} data-testid="progress-level"><div className="progress-fill" style={{ width: `${progressPercent}%` }} /></div>
              <div className="progress-meta"><span>Уровень {state.level}</span><span>Уровень {state.level + 1}</span></div>
            </section>
            <section className="panel daily-card" id="bonus">
              <div className="daily-top"><div><div className="eyebrow">Заходи каждый день</div><h2 className="daily-title">Бонус дня</h2><p className="daily-copy">Поддерживай серию и забирай больше с каждым днём.</p></div><Gift size={21} color="#e5c66d" /></div>
              <div className="daily-award" data-testid="text-daily-reward">+{fmt(state.dailyBonusReward)} <span>монет</span></div>
              <button className="small-button" onClick={handleBonus} disabled={!state.bonusAvailable} data-testid="button-claim-daily">
                {state.bonusAvailable ? 'Забрать бонус' : <><Check size={14} style={{ verticalAlign: '-3px', marginRight: 5 }} />Получено сегодня</>}
              </button>
              {(remainingText || (!state.bonusAvailable && state.nextDailyBonusAt)) && <span className="cooldown-note" data-testid="text-daily-cooldown">{remainingText || `Следующий бонус: ${new Date(state.nextDailyBonusAt as string).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`}</span>}
            </section>
          </aside>
        </div>
        <section className="panel content-section" id="tasks">
          <div className="section-head"><div><h2 className="section-title">Задания</h2><div className="section-kicker">Небольшие шаги — приятные награды</div></div><span className="section-count" data-testid="text-task-count">{availableTasks} активных</span></div>
          <div className="task-list">
            {state.tasks.filter((task) => task.active).map((task, index) => {
              const TaskIcon = index === 0 ? Target : index === 1 ? RotateCw : Gift;
              return <div className="task-row" key={task.key} data-testid={`row-task-${task.key}`}>
                <div className="task-icon"><TaskIcon size={18} /></div><div className="task-info"><div className="task-title" data-testid={`text-task-title-${task.key}`}>{task.title}</div><div className="task-desc">{task.description}</div></div>
                <span className="task-reward" data-testid={`text-task-reward-${task.key}`}>+{fmt(task.reward)}</span>
                {task.claimed ? <span className="task-status" data-testid={`status-task-${task.key}`}>Получено</span> : task.complete ? <button className="task-button" onClick={() => handleTask(task.key)} data-testid={`button-claim-task-${task.key}`}>Забрать</button> : <button className="task-button" disabled data-testid={`button-claim-task-${task.key}`}>В процессе</button>}
              </div>;
            })}
            {state.tasks.filter((task) => task.active).length === 0 && <div className="empty-state" data-testid="text-empty-tasks">Новые задания скоро появятся</div>}
          </div>
        </section>
        <section className="panel referral" id="referrals">
          <div className="ref-copy"><h2>Играть веселее вместе</h2><p>Отправь друзьям приглашение в игру. Просто поделись уникальной ссылкой — награды учитываются сервером.</p>
            <span className="referral-count" data-testid="text-referral-count">Приглашено друзей: {state.referralCount}</span>
          </div>
          <button className="invite-button" onClick={handleInvite} data-testid="button-share-invite"><Users size={17} />Пригласить друга<ArrowUpRight size={15} /></button>
        </section>
        <section className="panel content-section" id="profile">
          <div className="section-head"><div><h2 className="section-title">Твой профиль</h2><div className="section-kicker">Прогресс синхронизируется с сервером</div></div><ShieldCheck size={20} color="#c9a95c" /></div>
          <div className="task-list">
            <div className="task-row"><div className="task-icon"><UserRound size={18} /></div><div className="task-info"><div className="task-title" data-testid="text-profile-name">{name}</div><div className="task-desc">{state.username ? `@${state.username}` : `Telegram ID: ${state.telegramId}`}</div></div><span className="task-status">Уровень {state.level}</span></div>
            <div className="task-row"><div className="task-icon"><Sparkles size={18} /></div><div className="task-info"><div className="task-title">Всего опыта</div><div className="task-desc">Опыт за вращения, бонусы и задания</div></div><span className="task-reward" data-testid="text-total-xp">{fmt(state.experience)} XP</span></div>
            <div className="task-row"><div className="task-icon"><Users size={18} /></div><div className="task-info"><div className="task-title">Твоя ссылка</div><div className="task-desc referral-url" data-testid="text-referral-link">{referralLink}</div></div><span className="task-status" data-testid="text-referral-total">{state.referralCount} друзей</span></div>
          </div>
        </section>
        <div className="service-footnote" data-testid="status-service">Демо-режим: данные сохранены только на этой странице</div>
      </div>
      <nav className="bottom-nav" aria-label="Навигация по игре">
        <button className={`nav-item ${activeSection === 'game' ? 'active' : ''}`} onClick={() => goTo('game')} data-testid="nav-game"><House size={17} /><span>Игра</span></button>
        <button className={`nav-item ${activeSection === 'tasks' ? 'active' : ''}`} onClick={() => goTo('tasks')} data-testid="nav-tasks"><Target size={17} /><span>Задания</span></button>
        <button className={`nav-item ${activeSection === 'referrals' ? 'active' : ''}`} onClick={() => goTo('referrals')} data-testid="nav-referrals"><Users size={17} /><span>Друзья</span></button>
        <button className={`nav-item ${activeSection === 'profile' ? 'active' : ''}`} onClick={() => goTo('profile')} data-testid="nav-profile"><UserRound size={17} /><span>Профиль</span></button>
      </nav>
      <span className="sr-only"><CircleHelp />AssA Boinkers — игра с виртуальными монетами</span>
    </main>
  );
}
