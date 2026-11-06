import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useGameState } from '@/hooks/useGameState';
import { getTelegramUser, initializeTelegramApp, shareInviteLink } from '@/lib/telegram';
import type { TelegramUser } from '@/lib/telegram';
import {
  ArrowUpRight, Check, CircleHelp, Coins, Gift, House, Medal, RotateCw,
  ShieldCheck, Sparkles, Target, Users, UserRound, Zap,
} from 'lucide-react';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

function GameHome() {
  const {
    coins, spins, xp, level, levelProgress, xpPerLevel, streak, tasks,
    bonusAvailable, dailyBonusReward, spinCost, isSpinning, lastPrize,
    spin, claimDailyBonus, claimTask,
  } = useGameState();
  const [telegramUser, setTelegramUser] = useState<TelegramUser | undefined>();
  const [notice, setNotice] = useState('');
  const [activeSection, setActiveSection] = useState('game');
  const [spinResult, setSpinResult] = useState('');

  useEffect(() => {
    initializeTelegramApp();
    setTelegramUser(getTelegramUser());
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const displayName = telegramUser?.first_name
    ? `${telegramUser.first_name}${telegramUser.last_name ? ` ${telegramUser.last_name}` : ''}`
    : 'Игрок';
  const avatarLetter = (telegramUser?.first_name?.[0] || 'И').toUpperCase();
  const progressPercent = Math.max(0, Math.min(100, (levelProgress / xpPerLevel) * 100));
  const availableTasks = tasks.filter((task) => !task.isClaimed).length;

  const handleSpin = async () => {
    setSpinResult('');
    try {
      const prize = await spin();
      if (prize === null) {
        setNotice(coins < spinCost ? 'Не хватает монет для вращения' : 'Вращение уже идёт');
        return;
      }
      setSpinResult(prize > 0 ? `Выпало ${prize.toLocaleString('ru-RU')} монет` : 'В этот раз без выигрыша. Следующий может быть удачнее');
      setNotice(prize > 0 ? `Вы выиграли ${prize.toLocaleString('ru-RU')} монет` : 'Попробуйте ещё раз — удача рядом');
    } catch {
      setNotice('Не удалось завершить вращение. Попробуйте ещё раз');
    }
  };

  const handleBonus = () => {
    const reward = claimDailyBonus();
    if (reward === null) {
      setNotice('Ежедневный бонус уже получен');
      return;
    }
    setNotice(`Ежедневный бонус: +${reward.toLocaleString('ru-RU')} монет`);
  };

  const handleTask = (taskId: string) => {
    const reward = claimTask(taskId);
    setNotice(reward === null ? 'Задание пока недоступно' : `Награда зачислена: +${reward} монет`);
  };

  const handleInvite = () => {
    const inviteUrl = typeof window !== 'undefined' ? window.location.href : '';
    shareInviteLink(inviteUrl, 'Заходи в AssA Boinkers — крути, собирай монеты и открывай новые уровни!');
    setNotice('Откройте Telegram, чтобы отправить приглашение');
  };

  const goTo = (section: string) => {
    setActiveSection(section);
    const target = document.getElementById(section);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main className="game-shell">
      {notice && <div className="toast-message" role="status" data-testid="status-feedback">{notice}</div>}
      <div className="game-wrap">
        <header className="topbar">
          <div className="brand" data-testid="text-game-title">
            <span className="brand-mark"><Sparkles size={19} strokeWidth={1.8} /></span>
            AssA Boinkers
          </div>
          <button className="user-chip" onClick={() => goTo('profile')} data-testid="button-open-profile" aria-label="Открыть профиль">
            {telegramUser?.photo_url
              ? <img className="user-avatar" src={telegramUser.photo_url} alt="" data-testid="img-player-avatar" />
              : <span className="user-avatar" data-testid="img-player-avatar">{avatarLetter}</span>}
            <span data-testid="text-player-name">{displayName}</span>
            <ArrowUpRight size={14} />
          </button>
        </header>

        <section className="panel balance-panel" aria-label="Баланс и статистика">
          <div>
            <div className="eyebrow">Твой баланс</div>
            <div className="balance-value" data-testid="text-coin-balance">
              {coins.toLocaleString('ru-RU')} <span className="balance-unit">монет</span>
            </div>
          </div>
          <div className="mini-stats">
            <div className="stat-chip"><span className="eyebrow">Вращения</span><strong data-testid="text-spin-count">{spins}</strong></div>
            <div className="stat-chip"><span className="eyebrow">Серия</span><strong data-testid="text-streak">{streak} дн.</strong></div>
          </div>
        </section>

        <div className="game-grid" id="game">
          <section className="panel game-area">
            <div className="eyebrow">Крутить — значит расти</div>
            <h1 className="game-title">Поймай свой буст</h1>
            <p className="game-subtitle">Каждое вращение приближает к следующему уровню</p>
            <div className={`reel ${isSpinning ? 'spinning' : ''}`} aria-label={isSpinning ? 'Вращение барабанов' : 'Барабаны игры'} data-testid="display-game-reels">
              <div className="reel-cell"><Coins size={31} /></div>
              <div className="reel-cell"><Zap size={33} /></div>
              <div className="reel-cell"><Medal size={32} /></div>
            </div>
            <button className="spin-button" onClick={handleSpin} disabled={isSpinning || coins < spinCost} data-testid="button-spin">
              {isSpinning ? 'Крутим барабаны…' : <><RotateCw size={17} style={{ verticalAlign: '-3px', marginRight: 8 }} />КРУТИТЬ</>}
            </button>
            <div className="spin-cost" data-testid="text-spin-cost">Стоимость вращения: <b>{spinCost} монет</b></div>
            <div className="result-note" aria-live="polite" data-testid="text-spin-result">
              {isSpinning ? 'Барабаны уже в движении' : spinResult || (lastPrize !== null ? `Последний выигрыш: ${lastPrize.toLocaleString('ru-RU')} монет` : 'Твой следующий ход может всё изменить')}
            </div>
          </section>

          <aside className="side-column">
            <section className="panel level-card" aria-label="Прогресс уровня">
              <div className="level-head">
                <div>
                  <div className="eyebrow">Текущий ранг</div>
                  <div className="level-name">Уровень <span data-testid="text-player-level">{level}</span></div>
                </div>
                <div className="level-badge"><Medal size={23} /></div>
              </div>
              <p data-testid="text-level-xp">{levelProgress.toLocaleString('ru-RU')} / {xpPerLevel.toLocaleString('ru-RU')} XP до нового уровня</p>
              <div className="progress-track" role="progressbar" aria-label="Прогресс уровня" aria-valuenow={levelProgress} aria-valuemin={0} aria-valuemax={xpPerLevel} data-testid="progress-level">
                <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <div className="progress-meta"><span>Уровень {level}</span><span>Уровень {level + 1}</span></div>
            </section>
            <section className="panel daily-card" id="bonus">
              <div className="daily-top">
                <div>
                  <div className="eyebrow">Заходи каждый день</div>
                  <h2 className="daily-title">Бонус дня</h2>
                  <p className="daily-copy">Поддерживай серию и забирай больше с каждым днём.</p>
                </div>
                <Gift size={21} color="#e5c66d" />
              </div>
              <div className="daily-award" data-testid="text-daily-reward">+{dailyBonusReward.toLocaleString('ru-RU')} <span>монет</span></div>
              <button className="small-button" onClick={handleBonus} disabled={!bonusAvailable} data-testid="button-claim-daily">
                {bonusAvailable ? 'Забрать бонус' : <><Check size={14} style={{ verticalAlign: '-3px', marginRight: 5 }} />Получено сегодня</>}
              </button>
            </section>
          </aside>
        </div>

        <section className="panel content-section" id="tasks">
          <div className="section-head">
            <div>
              <h2 className="section-title">Задания</h2>
              <div className="section-kicker">Небольшие шаги — приятные награды</div>
            </div>
            <span className="section-count" data-testid="text-task-count">{availableTasks} активных</span>
          </div>
          <div className="task-list">
            {tasks.map((task, index) => {
              const TaskIcon = index === 0 ? Target : index === 1 ? RotateCw : Gift;
              return (
                <div className="task-row" key={task.id} data-testid={`row-task-${task.id}`}>
                  <div className="task-icon"><TaskIcon size={18} /></div>
                  <div className="task-info">
                    <div className="task-title" data-testid={`text-task-title-${task.id}`}>{task.title}</div>
                    <div className="task-desc">{task.description}</div>
                  </div>
                  <span className="task-reward">+{task.reward}</span>
                  {task.isClaimed
                    ? <span className="task-status" data-testid={`status-task-${task.id}`}>Получено</span>
                    : task.isComplete
                      ? <button className="task-button" onClick={() => handleTask(task.id)} data-testid={`button-claim-task-${task.id}`}>Забрать</button>
                      : <button className="task-button" disabled data-testid={`button-claim-task-${task.id}`}>В процессе</button>}
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel referral" id="referrals">
          <div className="ref-copy">
            <h2>Играть веселее вместе</h2>
            <p>Отправь друзьям приглашение в игру. Просто поделись ссылкой — без обещаний и лишних условий.</p>
          </div>
          <button className="invite-button" onClick={handleInvite} data-testid="button-share-invite">
            <Users size={17} /> Пригласить друга <ArrowUpRight size={15} />
          </button>
        </section>

        <section className="panel content-section" id="profile">
          <div className="section-head">
            <div>
              <h2 className="section-title">Твой профиль</h2>
              <div className="section-kicker">Весь прогресс хранится на этом устройстве</div>
            </div>
            <ShieldCheck size={20} color="#c9a95c" />
          </div>
          <div className="task-list">
            <div className="task-row">
              <div className="task-icon"><UserRound size={18} /></div>
              <div className="task-info"><div className="task-title" data-testid="text-profile-name">{displayName}</div><div className="task-desc">{telegramUser?.username ? `@${telegramUser.username}` : 'Профиль игрока'}</div></div>
              <span className="task-status">Уровень {level}</span>
            </div>
            <div className="task-row">
              <div className="task-icon"><Sparkles size={18} /></div>
              <div className="task-info"><div className="task-title">Всего опыта</div><div className="task-desc">Опыт за вращения, бонусы и задания</div></div>
              <span className="task-reward" data-testid="text-total-xp">{xp.toLocaleString('ru-RU')} XP</span>
            </div>
          </div>
        </section>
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

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={GameHome} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
