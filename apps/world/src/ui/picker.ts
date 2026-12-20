import { AVATAR_OPTIONS, AVATAR_PARTS, type AvatarPart, type CustomParts, type Look } from "@vb/world-shared";
import { CHARACTERS, SPRITE, type CharacterId } from "@vb/data";
import { avatarFace, avatarFrames } from "../gfx/avatarSprite.ts";
import { toCanvas } from "../gfx/pix.ts";
import { EXTRA_NAME_MAX, Extras, cleanExtraName, partsOf, type Extra } from "../net/Extras.ts";

export interface Me {
  name: string;
  look: Look;
  /** The extra this look came from, so it can be edited again. */
  extraId?: string;
}

const ME_KEY = "visconde-world-me";

export function loadMe(): Me | null {
  try {
    const raw = JSON.parse(localStorage.getItem(ME_KEY) ?? "null");
    return raw && typeof raw.name === "string" && raw.look ? (raw as Me) : null;
  } catch {
    return null;
  }
}

export function saveMe(me: Me): void {
  try {
    localStorage.setItem(ME_KEY, JSON.stringify(me));
  } catch {
    /* private mode */
  }
}

const PART_LABEL: Record<AvatarPart, string> = {
  skin: "Pele",
  style: "Cabelo",
  hair: "Cor do cabelo",
  shirt: "Camisa",
  pants: "Calça",
  eyes: "Olhos",
  extra: "Extra",
};

const WORDS: Record<string, string> = {
  skin: "clara", skinMid: "morena", skinDark: "negra",
  short: "curto", long: "longo", curly: "cacheado", bun: "coque", bald: "careca", hat: "gorro",
  black: "preto", darkWood: "castanho escuro", chestnut: "ruivo", wood: "castanho", gold: "dourado", tan: "caramelo",
  lightGrey: "grisalho", white: "branco", red: "vermelho", green: "verde", blue: "azul", plum: "ameixa", sky: "celeste",
  pink: "rosa", darkGreen: "verde escuro", ruby: "rubi", navy: "marinho", darkGrey: "cinza",
  none: "nada", glasses: "óculos", sunglasses: "óculos escuros", headphones: "fones",
};

export interface PickOptions {
  mode: "join" | "change";
  /** Crew members already online (greyed out). */
  taken: Set<CharacterId>;
  current?: Me | null;
  error?: string;
}

/**
 * Who are you? One of the 9 crew members, an extra from Orla's gallery, or a
 * new extra made here. Resolves with the choice, or null if closed (change mode).
 */
export function pick(opts: PickOptions): Promise<Me | null> {
  const root = document.getElementById("picker")!;
  root.classList.remove("hidden");
  return new Promise((resolve) => {
    const done = (me: Me | null) => {
      root.classList.add("hidden");
      root.replaceChildren();
      document.removeEventListener("keydown", onKey);
      resolve(me);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && opts.mode === "change") done(null);
    };
    document.addEventListener("keydown", onKey);
    showList(root, opts, done);
  });
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

function crewFace(index: number): HTMLElement {
  const scale = 72 / SPRITE.avatarSize;
  const face = el("div", { class: "face" });
  face.style.backgroundImage = "url(assets/gen/avatars.png)";
  face.style.backgroundSize = `${576 * scale}px ${32 * scale}px`;
  face.style.backgroundPosition = `${-index * SPRITE.avatarStride * scale}px 0`;
  return face;
}

function extraFace(parts: CustomParts): HTMLElement {
  const c = toCanvas(avatarFace(parts), 3);
  c.className = "face";
  return c;
}

function showList(root: HTMLElement, opts: PickOptions, done: (me: Me | null) => void): void {
  const box = el("div", { class: "box px-panel" });
  root.replaceChildren(box);
  box.append(
    el("h1", {}, opts.mode === "join" ? "Praça do Visconde" : "Trocar de visual"),
    el("p", {}, "Ande, converse com a galera e entre nas salas para jogar Orla's Christmas Eve, Traffic Lights e Visconde Battle."),
  );
  if (opts.error) box.append(el("p", { class: "err" }, opts.error));

  box.append(el("h2", {}, "A turma do Visconde"));
  const crew = el("div", { class: "grid" });
  for (const c of CHARACTERS) {
    const taken = opts.taken.has(c.id) && !(opts.current?.look.kind === "crew" && opts.current.look.id === c.id);
    const card = el("button", { class: "card" + (taken ? " taken" : ""), title: taken ? `${c.name} já está online` : c.nickname }, crewFace(c.index), c.name, el("small", {}, c.nickname));
    card.style.setProperty("--c", c.color);
    if (opts.current?.look.kind === "crew" && opts.current.look.id === c.id) card.classList.add("sel");
    if (taken) card.append(el("span", { class: "tag" }, "online"));
    else card.onclick = () => done({ name: c.name, look: { kind: "crew", id: c.id } });
    crew.append(card);
  }
  box.append(crew);

  box.append(el("h2", {}, "Extras"), el("p", {}, "Visitantes criados por qualquer pessoa, aqui ou no criador de avatares da Orla."));
  const extras = el("div", { class: "grid" });
  extras.style.marginTop = "10px";
  const renderExtras = () => {
    extras.replaceChildren();
    const make = el("button", { class: "card new" }, "+ criar", el("small", {}, "seu visitante"));
    make.onclick = () => showBuilder(root, opts, done);
    extras.append(make);
    for (const x of Extras.all().slice(0, 60)) {
      const card = el("button", { class: "card", title: Extras.isMine(x.id) ? "Seu visitante (clique com o botão direito para editar)" : "" }, extraFace(x), x.name);
      if (opts.current?.extraId === x.id) card.classList.add("sel");
      if (Extras.isMine(x.id)) {
        card.append(el("span", { class: "tag" }, "seu"));
        card.oncontextmenu = (e) => {
          e.preventDefault();
          showBuilder(root, opts, done, x);
        };
      }
      card.onclick = () => done({ name: x.name, look: { kind: "custom", ...partsOf(x) }, extraId: x.id });
      extras.append(card);
    }
  };
  renderExtras();
  box.append(extras);
  void Extras.refresh().then((fresh) => fresh && root.contains(extras) && renderExtras());

  if (opts.mode === "change") {
    const close = el("button", { class: "btn" }, "Voltar");
    close.onclick = () => done(null);
    box.append(el("div", { class: "row" }, close));
  }
}

function showBuilder(root: HTMLElement, opts: PickOptions, done: (me: Me | null) => void, editing?: Extra): void {
  let parts: CustomParts = editing ? partsOf(editing) : Extras.random();
  const box = el("div", { class: "box px-panel" });
  root.replaceChildren(box);
  box.append(el("h1", {}, editing ? "Editar visitante" : "Criar visitante"));

  // preview: walks round in a circle of directions
  const canvas = el("canvas", { width: "24", height: "32" });
  const ctx = canvas.getContext("2d")!;
  let frames = avatarFrames(parts);
  let tick = 0;
  const timer = window.setInterval(() => {
    if (!root.contains(canvas)) return window.clearInterval(timer);
    tick++;
    const row = [0, 3, 1, 2][Math.floor(tick / 16) % 4]!;
    ctx.clearRect(0, 0, 24, 32);
    frames[row * 4 + (tick % 4)]!.drawTo(ctx, 0, 0);
  }, 125);
  const face = el("div");
  const redraw = () => {
    frames = avatarFrames(parts);
    face.replaceChildren(extraFace(parts));
    ctx.clearRect(0, 0, 24, 32);
    frames[[0, 3, 1, 2][Math.floor(tick / 16) % 4]! * 4]!.drawTo(ctx, 0, 0);
  };
  redraw();

  const grid = el("div", { class: "parts" });
  for (const k of AVATAR_PARTS) {
    const list = AVATAR_OPTIONS[k] as readonly string[];
    const value = el("span", {}, WORDS[parts[k]] ?? parts[k]);
    const step = (d: number) => {
      const i = (list.indexOf(parts[k]) + d + list.length) % list.length;
      parts = { ...parts, [k]: list[i] } as CustomParts;
      value.textContent = WORDS[parts[k]] ?? parts[k];
      redraw();
    };
    const prev = el("button", { class: "btn small", "aria-label": `${PART_LABEL[k]} anterior` }, "<");
    const next = el("button", { class: "btn small", "aria-label": `${PART_LABEL[k]} seguinte` }, ">");
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    grid.append(el("div", {}, PART_LABEL[k]), el("div", { class: "ctl" }, prev, value, next));
  }
  const name = el("input", { type: "text", maxlength: String(EXTRA_NAME_MAX), placeholder: "SEU NOME", value: editing?.name ?? "" });
  name.addEventListener("input", () => (name.value = cleanExtraName(name.value)));
  const share = el("input", { type: "checkbox" });
  share.checked = true;
  grid.append(el("div", {}, "Nome"), name, el("label", { class: "share" }, share, "Mostrar na galeria de avatares da Orla (todos podem ver e usar)"));

  box.append(el("div", { class: "builder" }, el("div", { class: "preview" }, canvas, face), grid));

  const err = el("p", { class: "err hidden" });
  const random = el("button", { class: "btn" }, "Aleatório");
  random.onclick = () => {
    parts = Extras.random();
    showBuilderValues();
  };
  const back = el("button", { class: "btn" }, "Voltar");
  back.onclick = () => showList(root, opts, done);
  const go = el("button", { class: "btn go" }, "Entrar na praça");
  go.onclick = () => {
    const n = cleanExtraName(name.value).trim();
    if (!n) {
      err.textContent = "Escolha um nome.";
      err.classList.remove("hidden");
      name.focus();
      return;
    }
    const saved = Extras.save(parts, n, share.checked, editing?.id);
    done({ name: saved.name, look: { kind: "custom", ...partsOf(saved) }, extraId: saved.id });
  };
  box.append(err, el("div", { class: "row" }, back, random, go));
  name.focus();

  // refresh every value label after a random roll
  function showBuilderValues() {
    redraw();
    grid.querySelectorAll(".ctl span").forEach((s, i) => {
      const k = AVATAR_PARTS[i]!;
      s.textContent = WORDS[parts[k]] ?? parts[k];
    });
  }
}
