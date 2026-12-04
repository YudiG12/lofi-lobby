import "./python-dojo.css";

// "python dojo": a tiny course that opens when you sit at a cabin PC.
// Real Python, run by Pyodide (the official CPython compiled to WebAssembly).
// Single-player: progress lives in this browser's localStorage.
//
// Pyodide is pinned and loaded from jsDelivr on first use; the game still
// works without it — the panel just reports that Python could not start.

const PYODIDE_VERSION = "0.26.4";
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.js`;
const SAVE_KEY = "python-dojo";

const LEVELS = [
  {
    title: "olá, python",
    blurb: 'print() escreve texto na tela. Troque o "..." pela saudação — a saída precisa ser exata.',
    starter: '# cumprimente o lobby\nprint("...")\n',
    expected: "Olá, Lofi Lobby!",
    hint: 'print("Olá, Lofi Lobby!")',
  },
  {
    title: "variáveis",
    blurb: "Uma variável guarda um valor. Mude score para 100 e imprima.",
    starter: "score = 0  # TODO: faça ser 100\nprint(score)\n",
    expected: "100",
    hint: "score = 100\nprint(score)",
  },
  {
    title: "matemática",
    blurb: "O Python faz a conta pra você: + - * / e ** (potência).",
    starter: "# TODO: imprima o resultado de 17 * 23\nprint(0)\n",
    expected: "391",
    hint: "print(17 * 23)",
  },
  {
    title: "strings",
    blurb: 'Strings juntam com +. Conserte a ordem para imprimir "Ada Lovelace".',
    starter: 'first = "Ada"\nlast = "Lovelace"\nprint(last + " " + first)  # TODO: troque a ordem\n',
    expected: "Ada Lovelace",
    hint: 'first = "Ada"\nlast = "Lovelace"\nprint(first + " " + last)',
  },
  {
    title: "tipos",
    blurb: "type() diz que tipo de valor algo é.",
    starter: "x = 3.14\n# TODO: imprima o tipo de x\nprint(0)\n",
    expected: "<class 'float'>",
    hint: "x = 3.14\nprint(type(x))",
  },
  {
    title: "booleanos",
    blurb: "Comparações (== != > < >= <=) geram True ou False; and/or combinam.",
    starter: '# TODO: imprima se 10 > 5 e 3 == 3\nprint("...")\n',
    expected: "True",
    hint: "print(10 > 5 and 3 == 3)",
  },
  {
    title: "if / else",
    blurb: "if roda código só quando a condição é verdadeira; else cobre o resto.",
    starter: 'temperature = 35\n# TODO: imprima "quente" se temperature >= 30, senão "morno"\nprint("...")\n',
    expected: "quente",
    hint: 'temperature = 35\nif temperature >= 30:\n    print("quente")\nelse:\n    print("morno")',
  },
  {
    title: "if / elif / else",
    blurb: "elif encadeia mais condições. A primeira verdadeira vence.",
    starter: 'score = 87\n# TODO: imprima "A" para 90+, "B" para 80+, senão "C"\nprint("...")\n',
    expected: "B",
    hint: 'score = 87\nif score >= 90:\n    print("A")\nelif score >= 80:\n    print("B")\nelse:\n    print("C")',
  },
  {
    title: "for com range",
    blurb: "for repete um bloco para cada item. range(1, 6) conta de 1 a 5.",
    starter: "# TODO: imprima os números de 1 a 5, um por linha\n",
    expected: "1\n2\n3\n4\n5",
    hint: "for n in range(1, 6):\n    print(n)",
  },
  {
    title: "for numa lista",
    blurb: "for também percorre listas, um item por vez.",
    starter: 'colors = ["vermelho", "verde", "azul"]\n# TODO: imprima cada cor em uma linha\n',
    expected: "vermelho\nverde\nazul",
    hint: 'colors = ["vermelho", "verde", "azul"]\nfor c in colors:\n    print(c)',
  },
  {
    title: "passos do range",
    blurb: "range(início, fim, passo) pode pular números.",
    starter: "# TODO: imprima os pares 2, 4, 6, 8\n",
    expected: "2\n4\n6\n8",
    hint: "for n in range(2, 10, 2):\n    print(n)",
  },
  {
    title: "while",
    blurb: "while repete enquanto a condição for verdadeira. Mude a variável ou nunca acaba!",
    starter: 'n = 3\n# TODO: enquanto n > 0, imprima n e diminua; depois imprima "vai!"\n',
    expected: "3\n2\n1\nvai!",
    hint: 'n = 3\nwhile n > 0:\n    print(n)\n    n -= 1\nprint("vai!")',
  },
  {
    title: "funções",
    blurb: "def dá nome a um bloco reutilizável. Ele retorna um valor com return.",
    starter: "# TODO: defina triple(x) que retorna x * 3, e imprima triple(14)\n",
    expected: "42",
    hint: "def triple(x):\n    return x * 3\n\nprint(triple(14))",
  },
  {
    title: "dois argumentos",
    blurb: "Funções podem receber mais de um argumento, separados por vírgula.",
    starter: "# TODO: defina add(a, b) retornando a + b, e imprima add(20, 22)\n",
    expected: "42",
    hint: "def add(a, b):\n    return a + b\n\nprint(add(20, 22))",
  },
  {
    title: "f-strings",
    blurb: 'Uma f-string coloca variáveis dentro do texto: f"Oi {name}!"',
    starter: 'name = "Lua"\nage = 16\n# TODO: imprima "Lua tem 16 anos" com uma f-string\nprint("...")\n',
    expected: "Lua tem 16 anos",
    hint: 'name = "Lua"\nage = 16\nprint(f"{name} tem {age} anos")',
  },
  {
    title: "conta na f-string",
    blurb: "Dentro de uma f-string dá pra fazer conta e formatar: {price * 2:.2f}",
    starter: 'price = 19.99\n# TODO: imprima "Total: R$39.98" com uma f-string\nprint("...")\n',
    expected: "Total: R$39.98",
    hint: 'price = 19.99\nprint(f"Total: R${price * 2:.2f}")',
  },
  {
    title: "indexação",
    blurb: "Listas são ordenadas. nums[0] é o primeiro item, nums[-1] o último.",
    starter: "nums = [4, 8, 15, 16, 23, 42]\n# TODO: imprima o primeiro mais o último número\nprint(0)\n",
    expected: "46",
    hint: "nums = [4, 8, 15, 16, 23, 42]\nprint(nums[0] + nums[-1])",
  },
  {
    title: "append",
    blurb: "append() adiciona um item no fim de uma lista.",
    starter: 'fruits = ["maçã", "banana"]\n# TODO: adicione "cereja" e imprima a última fruta\nprint("...")\n',
    expected: "cereja",
    hint: 'fruits = ["maçã", "banana"]\nfruits.append("cereja")\nprint(fruits[-1])',
  },
  {
    title: "dicionários",
    blurb: 'Um dict guarda pares chave: valor. Consulte com person["chave"].',
    starter: 'person = {"name": "Ana", "age": 30}\n# TODO: imprima "Ana tem 30" com uma f-string\nprint("...")\n',
    expected: "Ana tem 30",
    hint: "person = {\"name\": \"Ana\", \"age\": 30}\nprint(f'{person[\"name\"]} tem {person[\"age\"]}')",
  },
  {
    title: "métodos de string",
    blurb: "strip() tira os espaços das pontas; upper() grita.",
    starter: 'msg = "  olá mundo  "\n# TODO: imprima sem espaços e em maiúsculas\nprint("...")\n',
    expected: "OLÁ MUNDO",
    hint: 'msg = "  olá mundo  "\nprint(msg.strip().upper())',
  },
];

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (p && Array.isArray(p.done)) return { done: p.done.slice(0, LEVELS.length), level: Math.min(p.level | 0, LEVELS.length - 1) };
  } catch {}
  return { done: LEVELS.map(() => false), level: 0 };
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  if (tag === "button") el.type = "button";
  return el;
}

export function createPythonDojo({ isActive, isOverlayBlocked, standUp }) {
  let pyodide = null;
  let pyodideLoading = null;
  let progress = loadProgress();
  let level = Math.min(progress.level, LEVELS.length - 1);

  const root = element("section", "glass dojo");
  root.id = "dojo";
  root.hidden = true;
  root.setAttribute("aria-labelledby", "dojo-title");
  root.addEventListener("keydown", (e) => {
    if (e.code === "Space" && e.target.closest("button")) e.stopPropagation();
  });

  const header = element("header");
  const title = element("h2", "", "dojo de python");
  title.id = "dojo-title";
  const levelLabel = element("span", "level", "");
  const up = element("button", "stand", "levantar");
  const key = element("kbd", "", "E");
  key.setAttribute("aria-hidden", "true");
  up.append(key);
  up.setAttribute("aria-keyshortcuts", "E");
  up.onclick = () => { up.blur(); standUp(); };
  header.append(title, levelLabel, up);

  const lesson = element("p", "lesson");
  const dots = element("div", "dots");
  dots.setAttribute("role", "tablist");
  dots.setAttribute("aria-label", "levels");

  const editor = element("textarea", "code");
  editor.spellcheck = false;
  editor.setAttribute("aria-label", "python code");
  editor.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      run();
    }
  });

  const output = element("pre", "out");
  output.setAttribute("aria-live", "polite");

  const footer = element("footer");
  const status = element("span", "status", "");
  const hintBtn = element("button", "hint", "dica");
  hintBtn.onclick = () => {
    hintBtn.blur();
    editor.value = LEVELS[level].hint + "\n";
    editor.focus();
  };
  const resetBtn = element("button", "reset", "resetar");
  resetBtn.onclick = () => { resetBtn.blur(); editor.value = LEVELS[level].starter; };
  const runBtn = element("button", "run", "rodar  ctrl+enter");
  runBtn.onclick = () => { runBtn.blur(); run(); };
  const nextBtn = element("button", "next", "próxima ▸");
  nextBtn.onclick = () => { nextBtn.blur(); if (level < LEVELS.length - 1) showLevel(level + 1); };
  footer.append(status, hintBtn, resetBtn, runBtn, nextBtn);

  root.append(header, lesson, dots, editor, output, footer);
  document.body.append(root);

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
    } catch {}
  }

  function showLevel(i) {
    level = i;
    progress.level = i;
    save();
    const l = LEVELS[i];
    lesson.textContent = l.blurb;
    editor.value = l.starter;
    output.textContent = "";
    status.textContent = "";
    levelLabel.textContent = `nível ${i + 1}/${LEVELS.length}`;
    nextBtn.disabled = i >= LEVELS.length - 1 || !progress.done[i];
    dots.replaceChildren(...LEVELS.map((_, j) => {
      const b = element("button", `dot${progress.done[j] ? " done" : ""}${j === i ? " here" : ""}${j > i && !progress.done[j - 1] ? " locked" : ""}`);
      b.type = "button";
      b.disabled = j > i && !progress.done[j - 1];
      b.setAttribute("aria-label", `nível ${j + 1}${progress.done[j] ? ", feito" : ""}`);
      b.title = LEVELS[j].title;
      b.onclick = () => { b.blur(); if (!b.disabled) showLevel(j); };
      return b;
    }));
  }

  async function ensurePyodide() {
    if (pyodide) return pyodide;
    if (!pyodideLoading) {
      status.textContent = "iniciando python… (o primeiro run baixa ele)";
      pyodideLoading = (async () => {
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = PYODIDE_URL;
          s.onload = resolve;
          s.onerror = () => reject(new Error("could not load pyodide"));
          document.head.append(s);
        });
        // global loadPyodide comes from the script above
        return globalThis.loadPyodide({ indexURL: `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/` });
      })();
    }
    try {
      pyodide = await pyodideLoading;
    } catch (e) {
      pyodideLoading = null;
      throw e;
    }
    return pyodide;
  }

  let running = false;
  async function run() {
    if (running) return;
    running = true;
    runBtn.disabled = true;
    const l = LEVELS[level];
    output.textContent = "";
    status.textContent = "rodando…";
    try {
      const py = await ensurePyodide();
      let out = "";
      let err = "";
      // pyodide's batched stdout delivers one line per call, without the "\n"
      py.setStdout({ batched: (t) => (out += t + "\n") });
      py.setStderr({ batched: (t) => (err += t + "\n") });
      await py.runPythonAsync(editor.value);
      const got = out.replace(/\n+$/, "");
      const want = l.expected.replace(/\n+$/, "");
      if (got === want) {
        status.textContent = "certo! boa.";
        status.classList.add("ok");
        if (!progress.done[level]) {
          progress.done[level] = true;
          save();
        }
        nextBtn.disabled = level >= LEVELS.length - 1;
        // refresh dots in place
        [...dots.children].forEach((d, j) => {
          d.classList.toggle("done", !!progress.done[j]);
          if (j === level + 1 && !progress.done[j]) d.disabled = false;
        });
      } else {
        status.textContent = err ? "o python deu erro ↓" : "quase — confira o output ↓";
        status.classList.remove("ok");
      }
      output.textContent = (err ? err + "\n" : "") + (out ? `→ ${out}` : "(sem saída)") +
        (!err && got !== want ? `\n\nesperado:\n${want}` : "");
    } catch (e) {
      status.textContent = "não consegui rodar python";
      status.classList.remove("ok");
      output.textContent = String(e?.message || e);
    } finally {
      running = false;
      runBtn.disabled = false;
    }
  }

  showLevel(level);

  let wasHidden = true;
  return {
    update() {
      const show = isActive() && !isOverlayBlocked();
      if (root.hidden === show) root.hidden = !show;
      if (show && wasHidden) editor.focus();
      wasHidden = root.hidden;
    },
  };
}
