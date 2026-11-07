import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  getGetAdminRewardsQueryKey,
  getGetGameStateQueryKey,
  getGetReferralSummaryQueryKey,
  getListAdminUsersQueryKey,
  useAdjustAdminUserCoins,
  useClaimDailyBonus,
  useClaimGameTask,
  useGetAdminRewards,
  useGetGameState,
  useGetReferralSummary,
  useHealthCheck,
  useListAdminUsers,
  useSpinGame,
  useUpdateAdminRewards,
  useUpdateAdminTask,
} from '@workspace/api-client-react';
import type { AdminTask, GameState } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTelegramApp, shareInviteLink } from '@/lib/telegram';
import {
  ArrowLeft, ArrowUpRight, Check, CircleHelp, Coins, Gift, House, Medal,
  RotateCw, Search, ShieldCheck, Sparkles, Target, Users, UserRound, Zap,
} from 'lucide-react';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();
const fmt = (value: number) => value.toLocaleString('ru-RU');
const arenaStyle = { '--arena-image': `url("${import.meta.env.BASE_URL}images/arcade-arena.webp")` } as CSSProperties;

function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const value = error as { status?: number; statusCode?: number; response?: { status?: number } };
  return value.status ?? value.statusCode ?? value.response?.status;
}

function friendlyError(error: unknown, fallback: string) {
  const status = errorStatus(error);
  if (status === 401) return 'Откройте игру в Telegram, чтобы продолжить';
  if (status === 403) return 'Доступ запрещён';
  return fallback;
}

function QueryNotice({ error, retry, fallback }: { error: unknown; retry: () => void; fallback: string }) {
  const status = errorStatus(error);
  return (
    <div className="query-notice" role="alert" data-testid="status-api-error">
      <ShieldCheck size={22} />
      <div><strong>{status === 401 ? 'Нужен Telegram' : status === 403 ? 'Нет доступа' : 'Не удалось загрузить данные'}</strong><p>{friendlyError(error, fallback)}</p></div>
      {status !== 401 && <button className="small-button" onClick={retry} data-testid="button-retry">Повторить</button>}
    </div>
  );
}

function GameHome() {
  const stateQuery = useGetGameState();
  const referralQuery = useGetReferralSummary();
  const health = useHealthCheck({ query: { staleTime: 60_000 } });
  const spinMutation = useSpinGame();
  const bonusMutation = useClaimDailyBonus();
  const taskMutation = useClaimGameTask();
  const [notice, setNotice] = useState('');
  const [spinResult, setSpinResult] = useState('');
  const [activeSection, setActiveSection] = useState('game');
  const [spinning, setSpinning] = useState(false);
  const [winMoment, setWinMoment] = useState(false);
  const [cooldown, setCooldown] = useState('');
  const state = stateQuery.data as GameState | undefined;

  useEffect(() => { initializeTelegramApp(); }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((new Date(cooldown).getTime() - Date.now()) / 1000));
      if (!remaining) { setCooldown(''); void queryClient.invalidateQueries({ queryKey: getGetGameStateQueryKey() }); }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (stateQuery.isLoading) return <main className="game-shell"><div className="game-wrap loading-wrap"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-balance" /><div className="skeleton skeleton-panel" /><div className="skeleton skeleton-panel short" /></div></main>;
  if (stateQuery.isError || !state) return <main className="game-shell"><div className="game-wrap"><QueryNotice error={stateQuery.error} retry={() => void stateQuery.refetch()} fallback="Проверьте подключение и повторите попытку." /></div></main>;

  const name = [state.firstName, state.lastName].filter(Boolean).join(' ') || 'Игрок';
  const levelProgress = state.experience % 500;
  const progressPercent = Math.max(0, Math.min(100, levelProgress / 5));
  const availableTasks = state.tasks.filter((task) => task.active && !task.claimed).length;

  const goTo = (section: string) => {
    setActiveSection(section);
    document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const refreshPlayer = () => {
    void queryClient.invalidateQueries({ queryKey: getGetGameStateQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetReferralSummaryQueryKey() });
  };
  const handleSpin = async () => {
    if (spinning || state.coins < state.spinCost) return;
    setSpinning(true); setSpinResult(''); setWinMoment(false);
    try {
      const result = await spinMutation.mutateAsync();
      if (result.coinsWon > 0) {
        setWinMoment(true);
        window.setTimeout(() => setWinMoment(false), 1500);
      }
      setSpinResult(result.coinsWon > 0 ? `Выпало ${fmt(result.coinsWon)} монет` : 'В этот раз без выигрыша. Следующий может быть удачнее');
      setNotice(result.coinsWon > 0 ? `Вы выиграли ${fmt(result.coinsWon)} монет` : 'Попробуйте ещё раз — удача рядом');
      refreshPlayer();
    } catch (error) {
      setNotice(friendlyError(error, 'Не удалось завершить вращение. Попробуйте ещё раз'));
    } finally {
      window.setTimeout(() => setSpinning(false), 1800);
    }
  };
  const handleBonus = async () => {
    try {
      const result = await bonusMutation.mutateAsync();
      setNotice(`Ежедневный бонус: +${fmt(result.reward)} монет`);
      refreshPlayer();
    } catch (error) {
      const value = error as { data?: { nextAvailableAt?: string }; nextAvailableAt?: string; status?: number };
      const next = value?.data?.nextAvailableAt ?? value?.nextAvailableAt;
      if (next) {
        setCooldown(next);
        setNotice(`Бонус уже получен. Следующая награда доступна ${new Date(next).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`);
      } else if (value?.status === 429) {
        setNotice('Ежедневный бонус ещё недоступен. Проверьте время следующего получения');
      } else {
        setNotice(friendlyError(error, 'Ежедневный бонус уже получен'));
      }
      refreshPlayer();
    }
  };
  const handleTask = async (key: string) => {
    try {
      const result = await taskMutation.mutateAsync({ taskKey: key });
      setNotice(`Награда зачислена: +${fmt(result.reward)} монет`);
      refreshPlayer();
    } catch (error) {
      setNotice(friendlyError(error, 'Задание пока недоступно'));
      refreshPlayer();
    }
  };
  const handleInvite = () => {
    if (!referralQuery.data?.referralLink) {
      setNotice('Ссылка приглашения пока недоступна');
      return;
    }
    shareInviteLink(referralQuery.data.referralLink, 'Заходи в AssA Boinkers — крути, собирай монеты и открывай новые уровни!');
    setNotice('Откройте Telegram, чтобы отправить приглашение');
  };
  const remainingText = cooldown ? `Повторно через ${Math.max(1, Math.ceil((new Date(cooldown).getTime() - Date.now()) / 1000))} сек.` : '';

  return (
    <main className="game-shell" style={arenaStyle}>
      {notice && <div className="toast-message" role="status" data-testid="status-feedback">{notice}</div>}
      <div className="game-wrap">
        <header className="topbar">
          <div className="brand" data-testid="text-game-title"><span className="brand-mark"><Sparkles size={19} /></span>AssA Boinkers</div>
          <div className="topbar-actions">
            {state.isAdmin && <a href="/admin" className="admin-link" data-testid="link-admin"><ShieldCheck size={15} />Админ-панель</a>}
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
          <section className={`panel game-area ${winMoment ? 'win-moment' : ''}`}>
            <div className="eyebrow">Крутить — значит расти</div><h1 className="game-title">Поймай свой буст</h1>
            <p className="game-subtitle">Каждое вращение приближает к следующему уровню</p>
            <img className="hero-mascots" src={`${import.meta.env.BASE_URL}images/mascot-duo.webp`} alt="Пурпурный и оранжевый герои AssA Boinkers" />
            <span className="coin-orbit" aria-hidden="true" />
            {winMoment && <div className="coin-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <span key={index} />)}</div>}
            <div className={`reel ${spinning ? 'spinning' : ''}`} aria-label={spinning ? 'Колесо удачи вращается' : 'Колесо удачи'} data-testid="display-game-reels"><div className="reel-cell"><Coins size={31} /></div><div className="reel-cell"><Zap size={33} /></div><div className="reel-cell"><Medal size={32} /></div></div>
            <button className="spin-button" onClick={handleSpin} disabled={spinning || spinMutation.isPending || state.coins < state.spinCost} data-testid="button-spin">
              {spinning || spinMutation.isPending ? 'Колесо крутится…' : <><RotateCw size={17} style={{ verticalAlign: '-3px', marginRight: 8 }} />КРУТИТЬ</>}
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
              <button className="small-button" onClick={handleBonus} disabled={!state.bonusAvailable || bonusMutation.isPending} data-testid="button-claim-daily">
                {bonusMutation.isPending ? 'Зачисляем…' : state.bonusAvailable ? 'Забрать бонус' : <><Check size={14} style={{ verticalAlign: '-3px', marginRight: 5 }} />Получено сегодня</>}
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
                {task.claimed ? <span className="task-status" data-testid={`status-task-${task.key}`}>Получено</span> : task.complete ? <button className="task-button" onClick={() => void handleTask(task.key)} disabled={taskMutation.isPending} data-testid={`button-claim-task-${task.key}`}>{taskMutation.isPending ? 'Зачисляем…' : 'Забрать'}</button> : <button className="task-button" disabled data-testid={`button-claim-task-${task.key}`}>В процессе</button>}
              </div>;
            })}
            {state.tasks.filter((task) => task.active).length === 0 && <div className="empty-state" data-testid="text-empty-tasks">Новые задания скоро появятся</div>}
          </div>
        </section>
        <section className="panel referral" id="referrals">
          <div className="ref-copy"><h2>Играть веселее вместе</h2><p>Отправь друзьям приглашение в игру. Просто поделись уникальной ссылкой — награды учитываются сервером.</p>
            {referralQuery.isLoading ? <div className="skeleton skeleton-line" /> : referralQuery.isError ? <span className="referral-count" data-testid="text-referral-count">Не удалось загрузить приглашения</span> : <span className="referral-count" data-testid="text-referral-count">Приглашено друзей: {referralQuery.data?.totalReferrals ?? state.referralCount}</span>}
          </div>
          <button className="invite-button" onClick={handleInvite} disabled={referralQuery.isLoading || referralQuery.isError} data-testid="button-share-invite"><Users size={17} />Пригласить друга<ArrowUpRight size={15} /></button>
        </section>
        <section className="panel content-section" id="profile">
          <div className="section-head"><div><h2 className="section-title">Твой профиль</h2><div className="section-kicker">Прогресс синхронизируется с сервером</div></div><ShieldCheck size={20} color="#c9a95c" /></div>
          <div className="task-list">
            <div className="task-row"><div className="task-icon"><UserRound size={18} /></div><div className="task-info"><div className="task-title" data-testid="text-profile-name">{name}</div><div className="task-desc">{state.username ? `@${state.username}` : `Telegram ID: ${state.telegramId}`}</div></div><span className="task-status">Уровень {state.level}</span></div>
            <div className="task-row"><div className="task-icon"><Sparkles size={18} /></div><div className="task-info"><div className="task-title">Всего опыта</div><div className="task-desc">Опыт за вращения, бонусы и задания</div></div><span className="task-reward" data-testid="text-total-xp">{fmt(state.experience)} XP</span></div>
            <div className="task-row"><div className="task-icon"><Users size={18} /></div><div className="task-info"><div className="task-title">Твоя ссылка</div><div className="task-desc referral-url" data-testid="text-referral-link">{referralQuery.data?.referralLink ?? 'Загружаем ссылку…'}</div></div><span className="task-status" data-testid="text-referral-total">{state.referralCount} друзей</span></div>
          </div>
        </section>
        <div className="service-footnote" data-testid="status-service">{health.data?.status === 'ok' ? 'Сервер игры подключён' : health.isError ? 'Проверка сервера недоступна' : 'Синхронизация с сервером'}</div>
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

function AdminGate() {
  const state = useGetGameState();
  if (state.isLoading) return <main className="game-shell" style={arenaStyle}><div className="game-wrap loading-wrap"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-panel" /></div></main>;
  if (state.isError) return <main className="game-shell" style={arenaStyle}><div className="game-wrap"><QueryNotice error={state.error} retry={() => void state.refetch()} fallback="Не удалось проверить права доступа." /></div></main>;
  if (!state.data?.isAdmin) return <main className="game-shell" style={arenaStyle}><div className="game-wrap"><div className="query-notice" role="alert" data-testid="status-admin-forbidden"><ShieldCheck size={22} /><div><strong>Доступ запрещён</strong><p>Административная панель доступна только администраторам.</p></div><a className="small-button back-button" href="/" data-testid="link-back-game"><ArrowLeft size={15} />Вернуться в игру</a></div></div></main>;
  return <AdminPanel />;
}

function AdminPanel() {
  const [search, setSearch] = useState('');
  const [committedSearch, setCommittedSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState('');
  const [adjustingUser, setAdjustingUser] = useState<string | null>(null);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const params = { q: committedSearch || undefined, limit: 10, offset };
  const usersQuery = useListAdminUsers(params);
  const rewardsQuery = useGetAdminRewards();
  const adjustment = useAdjustAdminUserCoins();
  const updateRewards = useUpdateAdminRewards();
  const updateTask = useUpdateAdminTask();
  const rewards = rewardsQuery.data;
  const [rewardValues, setRewardValues] = useState({ dailyBonusReward: 300, referralReward: 250, spinCost: 100 });
  const [taskValues, setTaskValues] = useState<Record<string, AdminTask>>({});

  useEffect(() => {
    if (!rewards) return;
    setRewardValues({ dailyBonusReward: rewards.dailyBonusReward, referralReward: rewards.referralReward, spinCost: rewards.spinCost });
    setTaskValues(Object.fromEntries(rewards.tasks.map((task) => [task.key, task])));
  }, [rewards]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const searchUsers = (event: FormEvent) => {
    event.preventDefault();
    setOffset(0);
    setCommittedSearch(search.trim());
  };
  const submitAdjustment = async (telegramId: string) => {
    const amount = Number(delta);
    if (!Number.isInteger(amount) || amount === 0 || reason.trim().length < 3) {
      setNotice('Укажите целое изменение баланса и причину не короче 3 символов');
      return;
    }
    try {
      await adjustment.mutateAsync({ telegramId, data: { delta: amount, reason: reason.trim() } });
      setNotice('Баланс игрока обновлён');
      setAdjustingUser(null); setDelta(''); setReason('');
      void queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
    } catch (error) { setNotice(friendlyError(error, 'Не удалось изменить баланс')); }
  };
  const saveRewards = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await updateRewards.mutateAsync({ data: {
        dailyBonusReward: Number(rewardValues.dailyBonusReward),
        referralReward: Number(rewardValues.referralReward),
        spinCost: Number(rewardValues.spinCost),
      } });
      setNotice('Параметры наград сохранены');
      void queryClient.invalidateQueries({ queryKey: getGetAdminRewardsQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getGetGameStateQueryKey() });
    } catch (error) { setNotice(friendlyError(error, 'Не удалось сохранить параметры')); }
  };
  const saveTask = async (task: AdminTask) => {
    try {
      await updateTask.mutateAsync({ taskKey: task.key, data: { title: task.title, description: task.description, reward: Number(task.reward), active: task.active } });
      setNotice(`Задание «${task.title}» сохранено`);
      void queryClient.invalidateQueries({ queryKey: getGetAdminRewardsQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getGetGameStateQueryKey() });
    } catch (error) { setNotice(friendlyError(error, 'Не удалось сохранить задание')); }
  };

  return <main className="game-shell admin-shell" style={arenaStyle}>
    {notice && <div className="toast-message" role="status" data-testid="status-admin-feedback">{notice}</div>}
    <div className="game-wrap admin-wrap">
      <header className="topbar"><a href="/" className="brand brand-link" data-testid="link-admin-home"><span className="brand-mark"><Sparkles size={19} /></span>AssA Boinkers</a><a href="/" className="admin-link" data-testid="link-admin-back"><ArrowLeft size={15} />В игру</a></header>
      <div className="admin-heading"><div><div className="eyebrow">Управление игрой</div><h1 className="game-title">Административная панель</h1></div><div className="admin-stamp"><ShieldCheck size={17} />Доступ администратора</div></div>
      <section className="panel admin-section">
        <div className="section-head"><div><h2 className="section-title">Игроки</h2><div className="section-kicker">Поиск по имени, username или Telegram ID</div></div><span className="section-count" data-testid="text-admin-user-total">{usersQuery.data ? `${fmt(usersQuery.data.total)} игроков` : 'Загрузка'}</span></div>
        <form className="admin-search" onSubmit={searchUsers}>
          <label className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти игрока" aria-label="Поиск игроков" data-testid="input-admin-search" /></label>
          <button className="small-button" type="submit" data-testid="button-admin-search">Найти</button>
        </form>
        {usersQuery.isLoading ? <div className="admin-skeleton"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /></div> : usersQuery.isError ? <QueryNotice error={usersQuery.error} retry={() => void usersQuery.refetch()} fallback="Не удалось загрузить игроков." /> : usersQuery.data?.users.length ? <div className="admin-users">
          {usersQuery.data.users.map((user) => <article className="admin-user-row" key={user.telegramId} data-testid={`row-admin-user-${user.telegramId}`}>
            <div className="admin-avatar">{(user.firstName || 'И')[0].toUpperCase()}</div>
            <div className="admin-user-info"><strong data-testid={`text-admin-user-${user.telegramId}`}>{[user.firstName, user.lastName].filter(Boolean).join(' ') || 'Игрок'}</strong><span>{user.username ? `@${user.username}` : `ID ${user.telegramId}`}</span></div>
            <div className="admin-user-metrics"><span><Coins size={14} />{fmt(user.coins)}</span><small>{user.spins} вращений · {user.referralCount} друзей</small></div>
            <button className="task-button admin-adjust-toggle" onClick={() => { setAdjustingUser(adjustingUser === user.telegramId ? null : user.telegramId); setDelta(''); setReason(''); }} data-testid={`button-adjust-user-${user.telegramId}`}>Изменить</button>
            {adjustingUser === user.telegramId && <form className="adjust-form" onSubmit={(event) => { event.preventDefault(); void submitAdjustment(user.telegramId); }}>
              <label>Изменение монет<input type="number" value={delta} onChange={(event) => setDelta(event.target.value)} placeholder="Например, 250" data-testid={`input-coin-delta-${user.telegramId}`} /></label>
              <label>Причина<input value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={160} placeholder="Укажите причину изменения" data-testid={`input-coin-reason-${user.telegramId}`} /></label>
              <button className="small-button" disabled={adjustment.isPending} data-testid={`button-save-coins-${user.telegramId}`}>{adjustment.isPending ? 'Сохраняем…' : 'Применить'}</button>
            </form>}
          </article>)}
        </div> : <div className="empty-state" data-testid="text-admin-users-empty">Игроки не найдены. Попробуйте изменить запрос.</div>}
        {usersQuery.data && <div className="pagination"><span data-testid="text-admin-pagination">{usersQuery.data.total ? `${offset + 1}–${Math.min(offset + usersQuery.data.users.length, usersQuery.data.total)} из ${usersQuery.data.total}` : 'Нет записей'}</span><div><button className="task-button" disabled={offset === 0 || usersQuery.isFetching} onClick={() => setOffset(Math.max(0, offset - 10))} data-testid="button-admin-previous">Назад</button><button className="task-button" disabled={offset + 10 >= usersQuery.data.total || usersQuery.isFetching} onClick={() => setOffset(offset + 10)} data-testid="button-admin-next">Дальше</button></div></div>}
      </section>
      <section className="panel admin-section">
        <div className="section-head"><div><h2 className="section-title">Параметры наград</h2><div className="section-kicker">Значения применяются на сервере для всех игроков</div></div><Gift size={20} color="#e5c66d" /></div>
        {rewardsQuery.isLoading ? <div className="admin-skeleton"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /></div> : rewardsQuery.isError ? <QueryNotice error={rewardsQuery.error} retry={() => void rewardsQuery.refetch()} fallback="Не удалось загрузить настройки наград." /> : <form className="reward-form" onSubmit={(event) => void saveRewards(event)}>
          <label>Ежедневный бонус, монет<input type="number" min="1" max="100000" value={rewardValues.dailyBonusReward} onChange={(event) => setRewardValues((value) => ({ ...value, dailyBonusReward: Number(event.target.value) }))} data-testid="input-daily-reward" /></label>
          <label>Награда за приглашение<input type="number" min="1" max="100000" value={rewardValues.referralReward} onChange={(event) => setRewardValues((value) => ({ ...value, referralReward: Number(event.target.value) }))} data-testid="input-referral-reward" /></label>
          <label>Стоимость вращения<input type="number" min="1" max="100000" value={rewardValues.spinCost} onChange={(event) => setRewardValues((value) => ({ ...value, spinCost: Number(event.target.value) }))} data-testid="input-spin-cost" /></label>
          <button className="small-button reward-save" disabled={updateRewards.isPending} data-testid="button-save-rewards">{updateRewards.isPending ? 'Сохраняем…' : 'Сохранить параметры'}</button>
        </form>}
      </section>
      <section className="panel admin-section">
        <div className="section-head"><div><h2 className="section-title">Задания</h2><div className="section-kicker">Настройка названий, наград и доступности</div></div><Target size={20} color="#c8a2e8" /></div>
        {rewardsQuery.isLoading ? <div className="skeleton skeleton-line" /> : rewardsQuery.isError ? <div className="empty-state">Настройки заданий недоступны</div> : <div className="admin-task-list">
          {rewards?.tasks.map((task) => {
            const value = taskValues[task.key] ?? task;
            return <div className="admin-task-editor" key={task.key} data-testid={`editor-admin-task-${task.key}`}>
              <div className="task-key-label">{task.key}</div>
              <label>Название<input value={value.title} onChange={(event) => setTaskValues((all) => ({ ...all, [task.key]: { ...value, title: event.target.value } }))} maxLength={80} data-testid={`input-task-title-${task.key}`} /></label>
              <label>Описание<input value={value.description} onChange={(event) => setTaskValues((all) => ({ ...all, [task.key]: { ...value, description: event.target.value } }))} maxLength={200} data-testid={`input-task-description-${task.key}`} /></label>
              <div className="task-editor-foot"><label>Награда<input type="number" min="1" max="100000" value={value.reward} onChange={(event) => setTaskValues((all) => ({ ...all, [task.key]: { ...value, reward: Number(event.target.value) } }))} data-testid={`input-task-reward-${task.key}`} /></label>
                <label className="toggle-label"><input type="checkbox" checked={value.active} onChange={(event) => setTaskValues((all) => ({ ...all, [task.key]: { ...value, active: event.target.checked } }))} data-testid={`input-task-active-${task.key}`} />Активно</label>
                <button className="task-button" onClick={() => void saveTask(value)} disabled={updateTask.isPending} data-testid={`button-save-task-${task.key}`}>{updateTask.isPending ? 'Сохраняем…' : 'Сохранить'}</button>
              </div>
            </div>;
          })}
        </div>}
      </section>
    </div>
  </main>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <RoutedErrorBoundary>
          <Switch>
            <Route path="/" component={GameHome} />
            <Route path="/admin" component={AdminGate} />
            <Route component={NotFound} />
          </Switch>
        </RoutedErrorBoundary>
      </WouterRouter>
      <Toaster />
    </TooltipProvider>
  </QueryClientProvider>;
}

export default App;
