import { EMOTES } from "@vb/world-shared";
import type { ConnectionStatus } from "../net/WorldClient.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** The DOM layer over the canvas: chat, status, area banner, prompts and toasts. */
export class Hud {
  readonly chatInput = $<HTMLInputElement>("chat-input");
  private log = $("chat-log");
  private banner = $("banner");
  private prompt = $("prompt");
  private toastEl = $("toast");
  private status = $("status");
  private statusText = $("status-text");
  private bannerTimer = 0;
  private toastTimer = 0;
  private retryBtn: HTMLButtonElement | null = null;
  private who = $("who");
  private whoOpen = false;

  constructor(onSend: (text: string) => void) {
    $("hud").classList.remove("hidden");
    if (matchMedia("(pointer: coarse)").matches) this.chatInput.placeholder = "toque para conversar";
    this.statusText.addEventListener("click", () => {
      if (this.status.dataset.s !== "online") return;
      this.whoOpen = !this.whoOpen;
      this.who.classList.toggle("hidden", !this.whoOpen);
      this.status.classList.toggle("open", this.whoOpen);
    });
    this.chatInput.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        const text = this.chatInput.value.trim();
        if (text) onSend(text);
        this.chatInput.value = "";
        this.chatInput.blur();
      } else if (e.key === "Escape") {
        this.chatInput.blur();
      }
    });
    this.chatInput.addEventListener("keyup", (e) => e.stopPropagation());
  }

  /** Calls back with true while there's text in a focused chat box, false otherwise. */
  onTypingChange(fn: (on: boolean) => void): void {
    let last = false;
    const check = () => {
      const on = this.typing && this.chatInput.value.trim().length > 0;
      if (on !== last) fn((last = on));
    };
    for (const ev of ["input", "blur", "focus"]) this.chatInput.addEventListener(ev, () => setTimeout(check));
  }

  onPromptClick(fn: () => void): void {
    this.prompt.addEventListener("click", fn);
  }

  get typing(): boolean {
    return document.activeElement === this.chatInput;
  }

  focusChat(): void {
    this.chatInput.focus();
  }

  addLine(name: string, text: string, color?: string): void {
    const line = document.createElement("div");
    line.className = "line";
    const b = document.createElement("b");
    b.textContent = `${name}: `;
    if (color) b.style.setProperty("--c", color);
    line.append(b, document.createTextNode(text));
    this.append(line);
  }

  system(text: string): void {
    const line = document.createElement("div");
    line.className = "sys";
    line.textContent = text;
    this.append(line);
  }

  clearChat(): void {
    this.log.replaceChildren();
  }

  private append(el: HTMLElement): void {
    const atBottom = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 24;
    this.log.append(el);
    while (this.log.childElementCount > 80) this.log.firstElementChild?.remove();
    if (atBottom) this.log.scrollTop = this.log.scrollHeight;
  }

  showBanner(text: string): void {
    this.banner.textContent = text;
    this.banner.style.opacity = "1";
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => (this.banner.style.opacity = "0"), 2600);
  }

  setPrompt(html: string | null): void {
    if (!html) {
      this.prompt.classList.add("hidden");
      return;
    }
    if (this.prompt.innerHTML !== html) this.prompt.innerHTML = html;
    this.prompt.classList.remove("hidden");
  }

  toast(text: string, ms = 3200): void {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = "1";
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.style.opacity = "0"), ms);
  }

  setStatus(s: ConnectionStatus, people: number, onRetry?: () => void): void {
    this.status.dataset.s = s;
    const words: Record<ConnectionStatus, string> = {
      online: people === 1 ? "online · só você" : `online · ${people} pessoas`,
      connecting: "conectando…",
      reconnecting: "reconectando…",
      offline: "offline · sozinho",
    };
    this.statusText.textContent = words[s];
    if (s === "offline" && onRetry) {
      if (!this.retryBtn) {
        this.retryBtn = document.createElement("button");
        this.retryBtn.textContent = "tentar conectar";
        this.status.append(this.retryBtn);
      }
      this.retryBtn.onclick = onRetry;
    } else {
      this.retryBtn?.remove();
      this.retryBtn = null;
    }
  }

  /** The who's-online list under the status box: one row per person, me first. */
  setRoster(rows: { name: string; where: string; me: boolean }[]): void {
    const items = rows.map(({ name, where, me }) => {
      const li = document.createElement("li");
      const b = document.createElement("b");
      b.textContent = me ? `${name} (você)` : name;
      const span = document.createElement("span");
      span.textContent = where;
      li.append(b, span);
      return li;
    });
    this.who.replaceChildren(...items);
    if (this.status.dataset.s !== "online" && this.whoOpen) {
      this.whoOpen = false;
      this.who.classList.add("hidden");
      this.status.classList.remove("open");
    }
  }

  /** The emote buttons over the chat box (keys 1–4 do the same). */
  onEmote(cb: (i: number) => void): void {
    const bar = $("emotes");
    bar.replaceChildren(
      ...EMOTES.map((emoji, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = emoji;
        b.title = `${emoji} (tecla ${i + 1})`;
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("click", () => cb(i));
        return b;
      }),
    );
  }
}
