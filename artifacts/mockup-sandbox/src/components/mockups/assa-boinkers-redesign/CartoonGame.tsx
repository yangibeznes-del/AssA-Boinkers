import { useState } from 'react';
import {
  ArrowUpRight, Check, Coins, Gift, House, Medal, RotateCw, Sparkles,
  Target, Users, UserRound, Zap,
} from 'lucide-react';
import './CartoonGame.css';

type Task = { key: string; title: string; description: string; reward: number; claimed: boolean; complete: boolean };
const money = (n: number) => n.toLocaleString('ru-RU');
const initialTasks: Task[] = [
  { key: 'spin', title: 'Сделай 5 вращений', description: 'Каждый ход приближает к новому уровню', reward: 250, claimed: false, complete: true },
  { key: 'invite', title: 'Позови друга в игру', description: 'Вместе веселее собирать монеты', reward: 500, claimed: false, complete: false },
  { key: 'bonus', title: 'Забери бонус дня', description: 'Заходи каждый день, чтобы не терять серию', reward: 150, claimed: true, complete: true },
];

export function CartoonGame() {
  const [coins, setCoins] = useState(12840);
  const [tasks, setTasks] = useState(initialTasks);
  const [spinning, setSpinning] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [bonus, setBonus] = useState(true);
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState('game');

  const announce = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(''), 2600);
  };
  const spin = () => {
    if (spinning || coins < 100) return;
    setSpinning(true);
    window.setTimeout(() => {
      const won = 250;
      setCoins((value) => value - 100 + won);
      setCelebrating(true);
      window.setTimeout(() => setCelebrating(false), 1500);
      setSpinning(false);
      announce(`Бум! +${money(won)} монет`);
    }, 1250);
  };
  const claimTask = (task: Task) => {
    setCoins((value) => value + task.reward);
    setTasks((items) => items.map((item) => item.key === task.key ? { ...item, claimed: true } : item));
    announce(`Награда зачислена: +${money(task.reward)} монет`);
  };
  const go = (id: string) => {
    setActive(id);
    document.getElementById(`mock-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return <main className="ab-preview">
    <div className="ab-backdrop" aria-hidden="true" />
    {notice && <div className="ab-toast" role="status">{notice}</div>}
    <div className="ab-wrap">
      <header className="ab-top">
        <div className="ab-brand"><span className="ab-brand-mark"><Sparkles size={19} /></span><span>AssA <b>Boinkers</b></span></div>
        <button className="ab-user" onClick={() => go('profile')} aria-label="Перейти в профиль игрока"><span className="ab-avatar">А</span><span>Александр</span><ArrowUpRight size={14} /></button>
      </header>

      <section className="ab-balance" aria-label="Баланс и игровые показатели">
        <div><span className="ab-label">ТВОЙ КОШЕЛЁК</span><div className="ab-coins" aria-live="polite">{money(coins)} <small>монет</small></div></div>
        <div className="ab-stats"><div><span>ХОДЫ</span><b>37</b></div><div><span>СЕРИЯ</span><b>6 дн.</b></div></div>
      </section>

      <section className={`ab-stage ${celebrating ? 'ab-celebrate' : ''}`} id="mock-game">
        <div className="ab-stage-copy"><span className="ab-label">АРЕНА УДАЧИ · № 08</span><h1>Поймай<br /><em>свой буст</em></h1><p>Каждый ход — новый шанс стать легендой.</p></div>
        <img className="ab-mascots" src="/__mockup/images/mascot-duo.webp" alt="Два пушистых героя AssA Boinkers — фиолетовый и оранжевый" />
        <div className="ab-coin-float ab-coin-one" aria-hidden="true" /><div className="ab-coin-float ab-coin-two" aria-hidden="true" />
        {celebrating && <div className="ab-coin-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <span key={index} />)}</div>}
        <div className={`ab-wheel ${spinning ? 'is-spinning' : ''}`} role="img" aria-label={spinning ? 'Колесо удачи вращается' : 'Колесо удачи с декоративными секторами'}>
          <span className="ab-wheel-icon icon-a"><Coins size={21} /></span><span className="ab-wheel-icon icon-b"><Zap size={21} /></span>
          <span className="ab-wheel-icon icon-c"><Medal size={21} /></span><span className="ab-wheel-icon icon-d"><Gift size={21} /></span>
          <span className="ab-wheel-center"><Sparkles size={23} /></span>
        </div>
        <div className="ab-pointer" aria-hidden="true" />
        <button className="ab-spin" onClick={spin} disabled={spinning || coins < 100} aria-label="Крутить колесо за 100 монет">
          <RotateCw size={17} className={spinning ? 'ab-button-spin' : ''} />{spinning ? 'КРУТИМ…' : 'КРУТИТЬ'}
        </button>
        <div className="ab-cost">Ход стоит <b>100 монет</b></div>
        <div className="ab-stage-foot"><span><span className="ab-live-dot" />ИГРА НАЧАЛАСЬ</span><span>Твой ход может всё изменить</span></div>
      </section>

      <section className="ab-progress">
        <div className="ab-level-icon"><Medal size={24} /></div>
        <div className="ab-progress-main"><div className="ab-progress-title"><span>Уровень 8</span><b>3870 / 4000 XP</b></div><div className="ab-progress-track"><i /></div><div className="ab-progress-caption"><span>Ещё немного до нового ранга</span><span>9</span></div></div>
        <div className="ab-level-stamp">08</div>
      </section>

      <section className="ab-daily">
        <div className="ab-daily-head"><div><span className="ab-label">ЗАХОДИ КАЖДЫЙ ДЕНЬ</span><h2>Серия в огне</h2><p>Шесть дней подряд — так держать!</p></div><div className="ab-flame">6<span>дней</span></div></div>
        <div className="ab-daily-bottom"><div className="ab-daily-prize"><Gift size={18} /><b>+300</b><span>монет</span></div><button className="ab-claim" disabled={!bonus} onClick={() => { setBonus(false); setCoins((value) => value + 300); announce('Ежедневный бонус: +300 монет'); }}>{bonus ? 'ЗАБРАТЬ БОНУС' : <><Check size={15} /> ПОЛУЧЕНО</>}</button></div>
      </section>

      <section className="ab-section" id="mock-tasks">
        <div className="ab-section-head"><div><span className="ab-label">МИССИИ ДНЯ</span><h2>Задания</h2></div><span className="ab-count">2 доступны</span></div>
        <div className="ab-task-list">{tasks.map((task, index) => <article className="ab-task" key={task.key}>
          <div className={`ab-task-icon task-${index}`}>{index === 0 ? <Target size={20} /> : index === 1 ? <Users size={20} /> : <Check size={20} />}</div>
          <div className="ab-task-info"><b>{task.title}</b><span>{task.description}</span></div>
          <div className="ab-task-action"><strong>+{money(task.reward)}</strong>{task.claimed ? <span className="ab-claimed">Готово</span> : task.complete ? <button onClick={() => claimTask(task)}>Забрать</button> : <span className="ab-in-progress">В пути</span>}</div>
        </article>)}</div>
      </section>

      <section className="ab-friends" id="mock-referrals">
        <div className="ab-friends-orb" aria-hidden="true"><Users size={27} /></div>
        <div><span className="ab-label">КОМАНДА РАСТЁТ</span><h2>Позови своих!</h2><p>Четыре друга уже в игре. Пригласи ещё — награда начислится автоматически.</p><b className="ab-friends-count">4 друга · +250 монет за приглашение</b></div>
        <button onClick={() => announce('Приглашение готово к отправке в Telegram')} aria-label="Пригласить друга в AssA Boinkers">ЗОВУ ДРУГА <ArrowUpRight size={16} /></button>
      </section>

      <section className="ab-profile" id="mock-profile">
        <div className="ab-section-head"><div><span className="ab-label">ТВОЙ ПЕРСОНАЖ</span><h2>Профиль игрока</h2></div><span className="ab-profile-level">LVL 08</span></div>
        <div className="ab-profile-row"><span className="ab-profile-avatar">А</span><div><b>Александр Иванов</b><span>@alex_ivanov · в игре с апреля</span></div><Sparkles size={18} /></div>
        <div className="ab-profile-stats"><div><span>ОПЫТ</span><b>3 870 XP</b></div><div><span>ВРАЩЕНИЙ</span><b>37</b></div><div><span>ДРУЗЕЙ</span><b>4</b></div></div>
      </section>
      <footer className="ab-footer"><span className="ab-footer-mark"><Sparkles size={14} /></span>МИР BOINKERS · СЕРВЕР НА СВЯЗИ</footer>
    </div>
    <nav className="ab-nav" aria-label="Разделы игры">
      <button className={active === 'game' ? 'active' : ''} onClick={() => go('game')} aria-label="Игра"><House size={18} /><span>Игра</span></button>
      <button className={active === 'tasks' ? 'active' : ''} onClick={() => go('tasks')} aria-label="Задания"><Target size={18} /><span>Задания</span></button>
      <button className={active === 'referrals' ? 'active' : ''} onClick={() => go('referrals')} aria-label="Друзья"><Users size={18} /><span>Друзья</span></button>
      <button className={active === 'profile' ? 'active' : ''} onClick={() => go('profile')} aria-label="Профиль"><UserRound size={18} /><span>Профиль</span></button>
    </nav>
  </main>;
}
