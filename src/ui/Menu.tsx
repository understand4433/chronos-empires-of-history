import { useState } from "react";
import { date, catalog, fmt, byId } from "../game/catalog.ts";
import { difficultyNames } from "../game/model.ts";
import type { World } from "../game/model.ts";
import { Icon, Modal, Rose, exportWorld } from "./shared.tsx";
import type { Init, Prefs, Slot } from "./shared.tsx";
import type { Template } from "./Management.tsx";
export function Menu({
  show,
  latest,
  load,
  newGame,
  busy,
}: {
  show: (s: string) => void;
  latest?: Slot;
  load: () => void;
  newGame: () => void;
  busy: boolean;
}) {
  return (
    <main className="peter-menu">
      <div className="peter-menu-art">
        <img
          src="/portraits/peter.jpg"
          alt="Пётр I. Портрет Годфри Неллера, 1698"
        />
      </div>
      <div className="peter-menu-content">
        <Rose size={48} />
        <p className="peter-overline">Chronos · Empires of History</p>
        <h1>
          Эпоха
          <br />
          Петра
        </h1>
        <p className="peter-menu-date">Москва, 1 января 1705 года</p>
        <nav aria-label="Главное меню">
          <button className="gold" disabled={busy} onClick={newGame}>
            Новая игра <Icon name="arrow" />
          </button>
          <button
            disabled={!latest || busy}
            title={
              latest
                ? latest.title + " · " + date(latest.at)
                : "Нет сохранённых кампаний"
            }
            onClick={load}
          >
            Продолжить игру <Icon name="play" />
          </button>
          <button onClick={() => show("Загрузить сохранение")}>
            Архив кампаний <Icon name="folder" />
          </button>
          <div className="peter-menu-links">
            <button onClick={() => show("Настройки")}>Настройки</button>
            <button onClick={() => show("Выход")}>Выход</button>
          </div>
        </nav>
        <small className="peter-menu-version">Windows x64 · Версия 0.6.0</small>
      </div>
    </main>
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
