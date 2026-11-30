import { useState } from "react";
import { scenario, date, catalog, fmt, byId } from "../game/catalog.ts";
import { basic } from "../game/world.ts";
import { difficultyNames, modes } from "../game/model.ts";
import type { Options, World } from "../game/model.ts";
import { Icon, Modal, Rose, Seal, Pair, exportWorld } from "./shared.tsx";
import type { Init, Prefs, Slot } from "./shared.tsx";
import type { Template } from "./Management.tsx";
export function Menu({
  show,
  latest,
  load,
}: {
  show: (s: string) => void;
  latest?: Slot;
  load: () => void;
}) {
  return (
    <main className="mainmenu">
      <div className="painting" />
      <div className="menu-shade" />
      <header className="menu-top">
        <span>
          <Rose size={34} /> ХРОНИКИ ДЕРЖАВ
        </span>
        <small>ИЗДАНИЕ ДЛЯ WINDOWS &nbsp; / &nbsp; v0.3.0</small>
      </header>
      <div className="menu-content">
        <div className="wordmark">
          <div className="ruleorn">
            <i />✧<i />
          </div>
          <h1>Chronos</h1>
          <div className="subtitle">EMPIRES OF HISTORY</div>
        </div>
        <nav aria-label="Главное меню">
          <button
            className="gold menu-primary"
            onClick={() => show("Новая кампания")}
          >
            <Icon name="quill" />
            Новая кампания
            <Icon name="arrow" />
          </button>
          <button
            disabled={!latest}
            title={
              latest
                ? latest.title + " · " + date(latest.at)
                : "Нет сохранённых кампаний"
            }
            onClick={load}
          >
            <Icon name="play" />
            Продолжить игру
          </button>
          {[
            ["Загрузить сохранение", "folder"],
            ["Исторические сценарии", "book"],
            ["Песочница", "compass"],
          ].map(([t, ic]) => (
            <button key={t} onClick={() => show(t)}>
              <Icon name={ic} />
              {t}
            </button>
          ))}
          <div className="menu-secondary">
            {[
              ["Настройки", "gear"],
              ["Энциклопедия", "book"],
              ["Модификации", "layers"],
              ["Выход", "exit"],
            ].map(([t, ic]) => (
              <button key={t} onClick={() => show(t)}>
                <Icon name={ic} size={15} />
                {t}
              </button>
            ))}
          </div>
        </nav>
      </div>
      <div className="art-credit">
        <span>Новгородский торг</span>
        <small>А. М. Васнецов · 1908–1909</small>
      </div>
      <div className="menu-footer">
        <span>ОДНОПОЛЬЗОВАТЕЛЬНАЯ СТРАТЕГИЯ</span>
        <span>❖</span>
        <span>ЛОКАЛЬНАЯ КАМПАНИЯ</span>
      </div>
    </main>
  );
}
export function Setup({
  sandbox,
  initialDifficulty,
  create,
  close,
  busy,
}: {
  sandbox: boolean;
  initialDifficulty: string;
  create: (o: Options) => void;
  close: () => void;
  busy: boolean;
}) {
  const [o, set] = useState<Options>({
    ...basic,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    difficulty: sandbox
      ? "Песочница"
      : difficultyNames.includes(initialDifficulty as Options["difficulty"])
        ? (initialDifficulty as Options["difficulty"])
        : "Нормальная",
    mode: sandbox ? "Режим режиссёра" : "Исторический реализм",
  });
  const update = <K extends keyof Options>(k: K, v: Options[K]) =>
    set({ ...o, [k]: v });
  const d = scenario.find((c) => c.id === o.player)!;
  return (
    <Modal title={sandbox ? "Песочница" : "Новая кампания"} close={close} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) create(o);
        }}
      >
        <div className="scenario-hero">
          <div>
            <small>СРЕДНЕВЕКОВЬЕ &nbsp; / &nbsp; 1 МАРТА 1400</small>
            <h2>От Новгорода до империи</h2>
          </div>
        </div>
        <div className="form-grid">
          <label>
            Держава
            <select
              value={o.player}
              onChange={(e) => update("player", e.target.value)}
            >
              {scenario.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Режим симуляции
            <select
              value={o.mode}
              onChange={(e) =>
                update("mode", e.target.value as Options["mode"])
              }
            >
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Имя правителя
            <input
              maxLength={55}
              placeholder={d.ruler}
              value={o.name}
              onChange={(e) => update("name", e.target.value)}
            />
          </label>
          <label>
            Династия
            <input
              maxLength={55}
              placeholder={d.house + " · можно указать Скалицкие"}
              value={o.house}
              onChange={(e) => update("house", e.target.value)}
            />
          </label>
          <label>
            Сложность
            <select
              value={o.difficulty}
              onChange={(e) =>
                update("difficulty", e.target.value as Options["difficulty"])
              }
            >
              {difficultyNames.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Случайные события
            <select
              value={o.events}
              onChange={(e) =>
                update("events", e.target.value as Options["events"])
              }
            >
              {["Редкие", "Обычные", "Частые", "Отключены"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Конечный год
            <input
              type="number"
              min="1401"
              max="3000"
              required
              value={o.endYear || ""}
              onChange={(e) => update("endYear", +e.target.value)}
            />
          </label>
          <label>
            Seed мира
            <input
              type="number"
              min="0"
              max="4294967295"
              required
              value={o.seed}
              onChange={(e) => update("seed", +e.target.value)}
            />
          </label>
        </div>
        <p className="muted">
          Пустые поля имени и династии используют персонажа сценария.
          Новгородский посадник — собирательный образ. Сложность меняет расходы
          всех держав на −9%, −4%, 0%, +7% или +15%.
        </p>
        <button disabled={busy} className="gold" type="submit">
          <Icon name="flag" />
          Начать кампанию
          <Icon name="arrow" />
        </button>
      </form>
    </Modal>
  );
}
export function Settings({
  initial,
  usage,
  secret,
  setSecret,
  save,
  close,
}: {
  initial: Prefs;
  usage: Init["usage"];
  secret: string;
  setSecret: (s: string) => void;
  save: (p: Prefs) => void;
  close: () => void;
}) {
  const [p, set] = useState({ ...initial });
  const field = <K extends keyof Prefs>(k: K, v: Prefs[K]) =>
    set({ ...p, [k]: v });
  return (
    <Modal title="Настройки" close={close} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(p);
        }}
      >
        <h3>Окно и звук</h3>
        <div className="form-grid">
          <label>
            Разрешение окна
            <select
              value={p.resolution}
              onChange={(e) => field("resolution", e.target.value)}
            >
              {[
                "1280×800",
                "1600×900",
                "1920×1080",
                "2560×1440",
                "3840×2160",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Масштаб интерфейса
            <select
              value={p.scale}
              onChange={(e) => field("scale", +e.target.value)}
            >
              {[0.8, 0.9, 1, 1.1, 1.25, 1.5].map((x) => (
                <option key={x} value={x}>
                  {x * 100}%
                </option>
              ))}
            </select>
          </label>
          <label>
            Громкость музыки · {Math.round(p.volume * 100)}%
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={p.volume}
              onChange={(e) => field("volume", +e.target.value)}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={p.fullscreen}
              onChange={(e) => field("fullscreen", e.target.checked)}
            />
            Полный экран
          </label>
          <label>
            Сложность новых кампаний
            <select
              value={p.difficulty}
              onChange={(e) => field("difficulty", e.target.value)}
            >
              {difficultyNames.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Язык интерфейса
            <select aria-label="Язык интерфейса">
              <option>Русский</option>
            </select>
          </label>
        </div>
        <h3>Государственный советник</h3>
        <label>
          Режим
          <select
            value={p.modelMode}
            onChange={(e) =>
              field("modelMode", e.target.value as Prefs["modelMode"])
            }
          >
            <option value="offline">Автономный · без модели</option>
            <option value="local">Локальная модель · совместимый API</option>
            <option value="cloud">Облачный API · по запросу</option>
          </select>
        </label>
        {p.modelMode !== "offline" && (
          <div className="form-grid">
            <label>
              Базовый адрес API
              <input
                type="url"
                required
                value={p.endpoint}
                onChange={(e) => field("endpoint", e.target.value)}
                placeholder="http://127.0.0.1:11434/v1"
              />
            </label>
            <label>
              Имя модели
              <input
                required
                value={p.model}
                maxLength={150}
                onChange={(e) => field("model", e.target.value)}
              />
            </label>
            <label>
              Ключ · только в памяти сеанса
              <input
                type="password"
                autoComplete="off"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
              />
            </label>
            {p.modelMode === "cloud" && (
              <>
                <label>
                  Общий лимит с начала учёта, USD
                  <input
                    type="number"
                    min=".001"
                    max="1000"
                    step="any"
                    required
                    value={p.cap}
                    onChange={(e) => field("cap", +e.target.value)}
                  />
                </label>
                <label>
                  Верхняя цена за 1 млн токенов, USD
                  <input
                    type="number"
                    min=".001"
                    max="10000"
                    step="any"
                    required
                    value={p.rate}
                    onChange={(e) => field("rate", +e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
        )}
        <p className="muted">
          Запросов {usage.calls}, из них облачных {usage.cloud}. Учтено{" "}
          {fmt(usage.tokens)} токенов. Израсходовано{" "}
          {(usage.spentUSD || 0).toFixed(4)} USD, зарезервировано{" "}
          {(usage.reservedUSD || 0).toFixed(4)} USD по введённому тарифу.
        </p>
        <button className="gold">Сохранить настройки</button>
      </form>
    </Modal>
  );
}
export const slotName = (s: string): string =>
  s.startsWith("backup-")
    ? "Резерв · " + slotName(s.slice(7))
    : { auto: "Автосохранение", manual: "Ручное", quick: "Быстрое" }[s] || s;
export function Archive({
  slots,
  w,
  close,
  load,
  importFile,
  save,
}: {
  slots: Slot[];
  w: World | null;
  close: () => void;
  load: (s: Slot) => void;
  importFile: (f: File) => void;
  save: (slot: string) => void;
}) {
  return (
    <Modal title="Архив кампаний" close={close}>
      <div className="actions">
        {w && (
          <>
            <button onClick={() => save("manual")}>
              <Icon name="save" />
              Сохранить вручную
            </button>
            <button onClick={() => exportWorld(w)}>Экспорт кампании</button>
          </>
        )}
        <label className="filebtn">
          Импорт кампании
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              if (e.target.files?.[0]) importFile(e.target.files[0]);
            }}
          />
        </label>
      </div>
      {!slots.length && (
        <p>
          В архиве пока нет кампаний. Начните новую игру или импортируйте файл
          сохранения.
        </p>
      )}
      {slots.map((s) => (
        <button
          key={s.campaign + s.slot}
          className="slot"
          onClick={() => load(s)}
        >
          <Icon name={s.slot.startsWith("backup") ? "clock" : "book"} />
          <span>
            <strong>{s.title}</strong>
            <small>
              {date(s.at)} · {slotName(s.slot)} ·{" "}
              {new Date(s.stamp).toLocaleString("ru-RU")}
            </small>
          </span>
          <Icon name="arrow" />
        </button>
      ))}
    </Modal>
  );
}
export function Encyclopedia({ close }: { close: () => void }) {
  return (
    <Modal title="Энциклопедия" close={close}>
      <h3>Как вести державу</h3>
      <p>
        Выберите провинцию на карте, откройте указы и подпишите пакет. Срок хода
        задаётся в нижней панели. После хода летопись сохраняет финансовый
        баланс и доклад совета.
      </p>
      <details open>
        <summary>Финансы и строительство</summary>
        <p>
          Бюджет ведётся в счётных рублях. Строительство требует 20% аванса,
          оставшаяся смета оплачивается по мере выполнения. Дефицит текущих
          расходов покрывается займом. При чрезмерном долге кредиторы требуют
          реструктуризации.
        </p>
      </details>
      <details>
        <summary>Карта и исторические данные</summary>
        <p>
          Политическая основа — Historical Basemaps, срез 1400 года (GPL-3.0).
          Русские княжества, владения внутри уний и игровые провинции обобщены
          для симуляции. Реки — Natural Earth. Население, границы провинций и
          экономические оценки условны.
        </p>
      </details>
      <details>
        <summary>Кампания и династии</summary>
        <p>
          В республиках нового правителя выбирает совет. Монархии передают
          власть наследнику. При утрате последней провинции в разделе
          «Государство» можно выбрать другую державу.
        </p>
      </details>
      <details>
        <summary>Управление и сохранения</summary>
        <p>
          Колесо — масштаб карты, перетаскивание — перемещение. F5 сохраняет
          быструю копию, F9 загружает её. После решений и ходов игра обновляет
          автосохранение. Архив хранится в профиле Windows.
        </p>
      </details>
      <details>
        <summary>Оформление</summary>
        <p>
          А. М. Васнецов, «Новгородский торг», 1908–1909. Шрифты Cormorant
          Garamond и Source Sans 3. Музыкальные фразы синтезируются локально.
          Атрибуция и лицензии включены в сборку.
        </p>
      </details>
    </Modal>
  );
}
export function Mods({
  mods,
  save,
  close,
}: {
  mods: Template[];
  save: (t: Template[]) => void;
  close: () => void;
}) {
  const [name, setName] = useState(""),
    [kind, setKind] = useState("road");
  return (
    <Modal title="Модификации" close={close}>
      <h3>Шаблоны национальных проектов</h3>
      <p>
        Шаблон добавляет именной проект во все кампании. Стоимость, сроки и
        требования наследуются от выбранной основы.
      </p>
      <label>
        Название
        <input
          value={name}
          maxLength={70}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Основа
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {catalog
            .filter((d) => d.months)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
      </label>
      <button
        className="gold"
        disabled={
          !name.trim() ||
          mods.some((m) => m.name === name.trim()) ||
          mods.length >= 30
        }
        onClick={() => {
          save([...mods, { name: name.trim(), kind }]);
          setName("");
        }}
      >
        Добавить шаблон
      </button>
      {mods.map((m, i) => (
        <div key={i} className="pair">
          <span>
            {m.name}
            <small>{byId[m.kind]?.name}</small>
          </span>
          <button onClick={() => save(mods.filter((_, j) => j !== i))}>
            Убрать
          </button>
        </div>
      ))}
    </Modal>
  );
}
export function Scenario({
  start,
  close,
}: {
  start: () => void;
  close: () => void;
}) {
  return (
    <Modal title="Исторические сценарии" close={close}>
      <div className="scenario-hero">
        <div>
          <small>1 МАРТА 1400</small>
          <h2>От Новгорода до империи</h2>
        </div>
      </div>
      <p>
        Торговая республика на Волхове выбирает своё будущее. У веча есть казна,
        северные владения и торговые связи. Дальнейшая история зависит от
        решений совета и соседних держав.
      </p>
      <Pair name="Игровой мир" value="17 держав · 37 провинций" />
      <Pair name="Начальная казна Новгорода" value="18 500 ₽" />
      <button className="gold" onClick={start}>
        <Seal />
        Выбрать державу
      </button>
    </Modal>
  );
}
