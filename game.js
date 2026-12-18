(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const setup = document.getElementById('setup');
  const gameShell = document.getElementById('gameShell');
  const characterGrid = document.getElementById('characterGrid');
  const startButton = document.getElementById('startButton');
  const pauseButton = document.getElementById('pauseButton');
  const resumeButton = document.getElementById('resumeButton');
  const restartButton = document.getElementById('restartButton');
  const changeCharacterButton = document.getElementById('changeCharacterButton');
  const backButton = document.getElementById('backButton');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const endOverlay = document.getElementById('endOverlay');
  const activeName = document.getElementById('activeName');
  const relicCount = document.getElementById('relicCount');
  const statusText = document.getElementById('statusText');
  const endTitle = document.getElementById('endTitle');
  const endMessage = document.getElementById('endMessage');
  const endEyebrow = document.getElementById('endEyebrow');

  const W = canvas.width;
  const H = canvas.height;
  const COLS = 17;
  const ROWS = 11;
  const CELL = W / COLS;
  const HOLE = { x: W / 2, y: H / 2, r: 101 };
  const DIRS = [
    { dc: 0, dr: -1, wall: 0, opposite: 2 },
    { dc: 1, dr: 0, wall: 1, opposite: 3 },
    { dc: 0, dr: 1, wall: 2, opposite: 0 },
    { dc: -1, dr: 0, wall: 3, opposite: 1 }
  ];

  const CAST = [
    { id: 'inrra', name: 'Victor Gym Inrra', tag: 'El tanque oscuro', emoji: '◉', description: 'El único de piel muy oscura. Que no lo confundan con una sombra.', color: '#6b4b9d', skin: '#21100f', kind: 'inrra', speed: 45 },
    { id: 'victor', name: 'Victor Gym', tag: 'El grandote', emoji: '●', description: 'Gordísimo. Su silueta ocupa media pantalla y media puerta.', color: '#d17b57', skin: '#f1d9c5', kind: 'fat', speed: 37 },
    { id: 'yhonatan', name: 'Yhonatan', tag: 'El gafado', emoji: '☂', description: 'La mala suerte lo encuentra incluso cuando está escondido.', color: '#e0a64f', skin: '#f1d9c5', kind: 'unlucky', speed: 46 },
    { id: 'kirito', name: 'Kirito', tag: 'El palito', emoji: '╱', description: 'Un palito central con palitos de brazos y piernas. Fin del diseño.', color: '#8bb8d9', skin: '#f1d9c5', kind: 'stick', speed: 53 },
    { id: 'mai', name: 'Mai Gym', tag: 'Espalda legendaria', emoji: '◆', description: 'Es mujer. Espalda y hombros exageradamente anchos, como pediste.', color: '#c875bd', skin: '#f1d9c5', kind: 'broad', speed: 45 },
    { id: 'yohannis', name: 'Yohannis', tag: 'El corredor perdido', emoji: '↗', description: 'Normal, algo rellenito y con piernas grandes. Corre sin rumbo fijo.', color: '#65b9a1', skin: '#f1d9c5', kind: 'runner', speed: 43 }
  ];

  let selectedId = 'yhonatan';
  let maze = null;
  let actors = [];
  let player = null;
  let relics = [];
  let collected = 0;
  let gameState = 'menu';
  let lastFrame = 0;
  let elapsed = 0;
  let holeRotation = 0;
  const keys = { up: false, down: false, left: false, right: false };

  function randomInt(max) { return Math.floor(Math.random() * max); }
  function randomBetween(min, max) { return min + Math.random() * (max - min); }
  function cellIndex(c, r) { return r * COLS + c; }
  function cellCenter(index) {
    const c = index % COLS;
    const r = Math.floor(index / COLS);
    return { x: (c + 0.5) * CELL, y: (r + 0.5) * CELL };
  }
  function cellAt(x, y) {
    const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL)));
    const r = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)));
    return cellIndex(c, r);
  }

  function buildCharacterCards() {
    characterGrid.innerHTML = '';
    CAST.forEach((person) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'character-card' + (person.id === selectedId ? ' selected' : '');
      button.dataset.id = person.id;
      button.setAttribute('aria-pressed', String(person.id === selectedId));
      button.innerHTML = `
        <span class="card-top">
          <span class="avatar-chip" aria-hidden="true">${person.emoji}</span>
          <span><span class="card-name">${person.name}</span><span class="card-tag">${person.tag}</span></span>
        </span>
        <span class="card-description">${person.description}</span>`;
      button.addEventListener('click', () => {
        selectedId = person.id;
        buildCharacterCards();
      });
      characterGrid.appendChild(button);
    });
  }

  function makeMaze() {
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = (c + 0.5) * CELL;
        const y = (r + 0.5) * CELL;
        const distance = Math.hypot(x - HOLE.x, y - HOLE.y);
        cells.push({ c, r, blocked: distance < HOLE.r + 39, walls: [true, true, true, true] });
      }
    }

    // Genera un laberinto conectado, dejando libre el gran hueco del centro.
    const visited = new Set();
    const carveFrom = (start) => {
      const stack = [start];
      visited.add(start);
      while (stack.length) {
        const current = stack[stack.length - 1];
        const cell = cells[current];
        const options = [];
        DIRS.forEach((dir, dirIndex) => {
          const nc = cell.c + dir.dc;
          const nr = cell.r + dir.dr;
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) return;
          const next = cellIndex(nc, nr);
          if (!cells[next].blocked && !visited.has(next)) options.push({ next, dirIndex, dir });
        });
        if (!options.length) {
          stack.pop();
          continue;
        }
        const choice = options[randomInt(options.length)];
        cell.walls[choice.dir.wall] = false;
        cells[choice.next].walls[choice.dir.opposite] = false;
        visited.add(choice.next);
        stack.push(choice.next);
      }
    };

    const startIndex = cellIndex(0, ROWS - 1);
    carveFrom(startIndex);
    // Por seguridad, abre también cualquier componente que haya quedado separado.
    cells.forEach((cell, index) => {
      if (!cell.blocked && !visited.has(index)) carveFrom(index);
    });

    const walls = [];
    cells.forEach((cell) => {
      if (cell.blocked) return;
      const x = cell.c * CELL;
      const y = cell.r * CELL;
      if (cell.walls[0]) walls.push({ x1: x, y1: y, x2: x + CELL, y2: y });
      if (cell.walls[3]) walls.push({ x1: x, y1: y, x2: x, y2: y + CELL });
      const eastCell = cell.c < COLS - 1 ? cells[cellIndex(cell.c + 1, cell.r)] : null;
      const southCell = cell.r < ROWS - 1 ? cells[cellIndex(cell.c, cell.r + 1)] : null;
      if (cell.walls[2] && (cell.r === ROWS - 1 || southCell?.blocked)) walls.push({ x1: x, y1: y + CELL, x2: x + CELL, y2: y + CELL });
      if (cell.walls[1] && (cell.c === COLS - 1 || eastCell?.blocked)) walls.push({ x1: x + CELL, y1: y, x2: x + CELL, y2: y + CELL });
    });
    return { cells, walls, safeCells: cells.map((cell, index) => ({ cell, index })).filter(({ cell }) => !cell.blocked) };
  }

  function canTravel(index, dirIndex) {
    const cell = maze.cells[index];
    if (!cell || cell.blocked || cell.walls[dirIndex]) return null;
    const dir = DIRS[dirIndex];
    const nc = cell.c + dir.dc;
    const nr = cell.r + dir.dr;
    if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) return null;
    const next = cellIndex(nc, nr);
    return maze.cells[next].blocked ? null : next;
  }

  function findPath(from, to) {
    if (from === to) return [];
    const queue = [from];
    const previous = new Map([[from, -1]]);
    for (let q = 0; q < queue.length; q++) {
      const current = queue[q];
      for (let d = 0; d < 4; d++) {
        const next = canTravel(current, d);
        if (next === null || previous.has(next)) continue;
        previous.set(next, current);
        if (next === to) {
          const path = [];
          let node = to;
          while (node !== from) { path.unshift(node); node = previous.get(node); }
          return path;
        }
        queue.push(next);
      }
    }
    return [];
  }

  function randomSafeCell(exclude = []) {
    const options = maze.safeCells.map((item) => item.index).filter((index) => !exclude.includes(index));
    return options.length ? options[randomInt(options.length)] : cellIndex(COLS - 1, 0);
  }

  function chooseTarget(actor) {
    const current = cellAt(actor.x, actor.y);
    let target = randomSafeCell([current]);
    if (actor.id === 'yohannis') {
      // Yohannis cambia de rumbo a menudo: corre por el mapa sin ir a toda velocidad.
      target = randomSafeCell([current]);
    }
    actor.path = findPath(current, target);
    actor.pathTarget = actor.path.length ? actor.path.shift() : null;
    actor.rethink = actor.id === 'yohannis' ? randomBetween(0.65, 1.25) : randomBetween(1.8, 3.7);
  }

  function makeActor(person, index, isPlayer) {
    const preferred = index === 0 ? cellIndex(0, ROWS - 1) : randomSafeCell([cellIndex(0, ROWS - 1), cellIndex(COLS - 1, 0)]);
    const pos = cellCenter(preferred);
    return {
      ...person,
      x: pos.x,
      y: pos.y,
      radius: person.kind === 'fat' || person.kind === 'broad' ? 11 : 7,
      isPlayer,
      alive: true,
      path: [],
      pathTarget: null,
      rethink: randomBetween(0.2, 1.2),
      bob: Math.random() * Math.PI * 2,
      hurtTime: 0,
      speechTime: 0,
      badLuckHits: 0,
      hazardTimer: randomBetween(5.5, 8.5),
      hazardText: '',
      hazardTime: 0,
      fallTime: 0,
      wobble: 0
    };
  }

  function spawnRelics() {
    const chosen = [];
    const start = cellIndex(0, ROWS - 1);
    const exit = cellIndex(COLS - 1, 0);
    while (chosen.length < 3) {
      const candidate = randomSafeCell([start, exit, ...chosen]);
      const point = cellCenter(candidate);
      if (Math.hypot(point.x - HOLE.x, point.y - HOLE.y) < 190) continue;
      if (chosen.some((other) => Math.hypot(cellCenter(other).x - point.x, cellCenter(other).y - point.y) < 135)) continue;
      chosen.push(candidate);
    }
    return chosen.map((index) => ({ ...cellCenter(index), taken: false, phase: Math.random() * 6 }));
  }

  function startGame() {
    maze = makeMaze();
    collected = 0;
    elapsed = 0;
    actors = [];
    const selected = CAST.find((person) => person.id === selectedId) || CAST[2];
    player = makeActor(selected, 0, true);
    actors.push(player);
    CAST.filter((person) => person.id !== selectedId).forEach((person, i) => {
      const actor = makeActor(person, i + 1, false);
      // Evita que dos panas aparezcan exactamente en la misma casilla.
      let attempts = 0;
      while (actors.some((other) => Math.hypot(other.x - actor.x, other.y - actor.y) < 52) && attempts < 20) {
        const index = randomSafeCell();
        const point = cellCenter(index);
        actor.x = point.x;
        actor.y = point.y;
        attempts++;
      }
      actors.push(actor);
    });
    relics = spawnRelics();
    activeName.textContent = selected.name;
    relicCount.textContent = '0 / 3';
    statusText.textContent = 'Encuentra las 3 reliquias';
    setup.classList.add('hidden');
    gameShell.classList.remove('hidden');
    pauseOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
    gameState = 'playing';
    lastFrame = performance.now();
    requestAnimationFrame(loop);
  }

  function collidesWithWall(x, y, radius) {
    if (x < radius + 4 || x > W - radius - 4 || y < radius + 4 || y > H - radius - 4) return true;
    for (const wall of maze.walls) {
      if (wall.x1 === wall.x2) {
        const nearestY = Math.max(Math.min(y, Math.max(wall.y1, wall.y2)), Math.min(wall.y1, wall.y2));
        if (Math.abs(x - wall.x1) < radius + 2 && Math.abs(y - nearestY) < radius + 2) return true;
      } else {
        const nearestX = Math.max(Math.min(x, Math.max(wall.x1, wall.x2)), Math.min(wall.x1, wall.x2));
        if (Math.abs(y - wall.y1) < radius + 2 && Math.abs(x - nearestX) < radius + 2) return true;
      }
    }
    return false;
  }

  function fallActor(actor) {
    if (!actor.alive) return;
    actor.alive = false;
    actor.fallTime = 1.4;
    actor.speechTime = actor.id === 'yhonatan' ? 9 : 3.5;
    actor.hazardText = actor.id === 'yhonatan' ? 'mala suerte que tengo' : '¡AL VACÍO!';
    if (actor.isPlayer) finishGame(false, actor.id === 'yhonatan' ? 'mala suerte que tengo' : `${actor.name} cayó en el vacío.`);
  }

  function moveActor(actor, dx, dy) {
    if (!actor.alive) return;
    const nextX = actor.x + dx;
    const nextY = actor.y + dy;
    const holeDistance = Math.hypot(nextX - HOLE.x, nextY - HOLE.y);
    if (holeDistance < HOLE.r + actor.radius + 3) {
      fallActor(actor);
      return;
    }
    if (!collidesWithWall(nextX, actor.y, actor.radius)) actor.x = nextX;
    if (!collidesWithWall(actor.x, nextY, actor.radius)) actor.y = nextY;
  }

  function triggerBadLuck(actor) {
    const events = [
      '🐦 ¡UN PÁJARO LO ATACA!',
      '🐕 ¡UN PERRO LO PERSIGUE!',
      '🪨 ¡TROPEZÓN ÉPICO!',
      '🔥 ¡COGIÓ CANDELA!'
    ];
    actor.badLuckHits++;
    actor.hazardText = events[randomInt(events.length)];
    actor.hazardTime = 2.1;
    actor.hurtTime = 1.15;
    actor.wobble = 1.15;
    actor.hazardTimer = randomBetween(7.5, 10.5);
    if (actor.badLuckHits >= 3) {
      actor.alive = false;
      actor.speechTime = 9;
      actor.hazardText = 'mala suerte que tengo';
      actor.hazardTime = 9;
      if (actor.isPlayer) finishGame(false, 'mala suerte que tengo');
    }
  }

  function updateActor(actor, dt) {
    actor.bob += dt * (actor.id === 'yohannis' ? 12 : 7);
    actor.hurtTime = Math.max(0, actor.hurtTime - dt);
    actor.hazardTime = Math.max(0, actor.hazardTime - dt);
    actor.speechTime = Math.max(0, actor.speechTime - dt);
    actor.wobble = Math.max(0, actor.wobble - dt);
    if (!actor.alive) return;

    if (actor.id === 'yhonatan') {
      actor.hazardTimer -= dt;
      if (actor.hazardTimer <= 0) triggerBadLuck(actor);
      if (!actor.alive) return;
    }

    if (actor.isPlayer && actor.id !== 'yohannis') {
      let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (dx || dy) {
        const length = Math.hypot(dx, dy) || 1;
        const speed = actor.id === 'victor' ? 105 : actor.id === 'kirito' ? 142 : 124;
        moveActor(actor, (dx / length) * speed * dt, (dy / length) * speed * dt);
      }
      return;
    }

    if (actor.isPlayer && actor.id === 'yohannis') {
      const manualX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const manualY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (manualX || manualY) {
        const length = Math.hypot(manualX, manualY) || 1;
        moveActor(actor, manualX / length * 118 * dt, manualY / length * 118 * dt);
        return;
      }
    }

    actor.rethink -= dt;
    if (!actor.pathTarget || actor.rethink <= 0) chooseTarget(actor);
    if (!actor.pathTarget) return;
    const target = cellCenter(actor.pathTarget);
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 3.5) {
      actor.pathTarget = actor.path.length ? actor.path.shift() : null;
      if (!actor.pathTarget) chooseTarget(actor);
      return;
    }
    const speed = actor.id === 'yohannis' ? 43 : actor.id === 'victor' ? 31 : actor.id === 'kirito' ? 48 : 37;
    const step = Math.min(distance, speed * dt);
    const beforeX = actor.x;
    const beforeY = actor.y;
    moveActor(actor, dx / distance * step, dy / distance * step);
    if (Math.abs(actor.x - beforeX) + Math.abs(actor.y - beforeY) < 0.1) {
      actor.pathTarget = null;
      actor.rethink = 0;
    }
  }

  function updateGame(dt) {
    elapsed += dt;
    holeRotation += dt * 0.18;
    actors.forEach((actor) => updateActor(actor, dt));
    if (gameState !== 'playing') return;

    relics.forEach((relic) => {
      if (!relic.taken && Math.hypot(player.x - relic.x, player.y - relic.y) < 20) {
        relic.taken = true;
        collected++;
        relicCount.textContent = `${collected} / 3`;
        statusText.textContent = collected === 3 ? '¡Salida desbloqueada!' : `Reliquia encontrada · faltan ${3 - collected}`;
      }
    });
    const exit = cellCenter(cellIndex(COLS - 1, 0));
    if (collected === 3 && Math.hypot(player.x - exit.x, player.y - exit.y) < 21) finishGame(true, 'Escapaste con las tres reliquias. Increíblemente, alguien del grupo tomó una buena decisión.');
  }

  function drawBackground() {
    ctx.fillStyle = '#171523';
    ctx.fillRect(0, 0, W, H);
    const gradient = ctx.createRadialGradient(W * .52, H * .48, 20, W * .52, H * .48, 560);
    gradient.addColorStop(0, '#211b32');
    gradient.addColorStop(1, '#11101a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(200,180,255,.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += CELL) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += CELL) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
  }

  function drawMaze() {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#625779';
    ctx.lineWidth = 5;
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = 5;
    maze.walls.forEach((wall) => {
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1);
      ctx.lineTo(wall.x2, wall.y2);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawHole() {
    ctx.save();
    const pulse = 1 + Math.sin(elapsed * 2.1) * .025;
    const outer = HOLE.r + 15;
    const rim = ctx.createRadialGradient(HOLE.x, HOLE.y, HOLE.r * .76, HOLE.x, HOLE.y, outer);
    rim.addColorStop(0, '#05040a');
    rim.addColorStop(.72, '#0b0812');
    rim.addColorStop(.88, '#58356d');
    rim.addColorStop(1, 'rgba(210,103,220,.06)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(HOLE.x, HOLE.y, outer * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(200,125,230,.52)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 10]);
    ctx.beginPath();
    ctx.arc(HOLE.x, HOLE.y, HOLE.r + 5, holeRotation, Math.PI * 2 + holeRotation);
    ctx.stroke();
    ctx.setLineDash([]);

    const center = ctx.createRadialGradient(HOLE.x - 20, HOLE.y - 24, 5, HOLE.x, HOLE.y, HOLE.r);
    center.addColorStop(0, '#1c1028');
    center.addColorStop(.44, '#090710');
    center.addColorStop(1, '#020207');
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(HOLE.x, HOLE.y, HOLE.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(HOLE.x, HOLE.y);
    ctx.rotate(-holeRotation * 2.2);
    ctx.strokeStyle = 'rgba(150,90,190,.18)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 28 + i * 19, 12 + i * 13, i * .7, 0, Math.PI * 1.55);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(208,173,230,.64)';
    ctx.font = '800 10px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EL VACÍO', HOLE.x, HOLE.y + 5);
    ctx.restore();
  }

  function drawRelicsAndExit() {
    relics.forEach((relic) => {
      if (relic.taken) return;
      const pulse = 1 + Math.sin(elapsed * 4 + relic.phase) * .12;
      ctx.save();
      ctx.translate(relic.x, relic.y);
      ctx.shadowColor = '#ffe28a';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffe18b';
      ctx.beginPath();
      ctx.arc(0, 0, 7 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff4c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(0, 12);
      ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.restore();
    });

    const exit = cellCenter(cellIndex(COLS - 1, 0));
    ctx.save();
    ctx.translate(exit.x, exit.y);
    ctx.fillStyle = collected === 3 ? 'rgba(93,222,155,.22)' : 'rgba(140,228,177,.07)';
    ctx.strokeStyle = collected === 3 ? '#8ce4b1' : '#53685e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-15, -17, 30, 34, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = collected === 3 ? '#a9ffd0' : '#74887d';
    ctx.font = '900 17px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↗', 0, 6);
    ctx.restore();
  }

  function drawAvatar(actor) {
    const bob = actor.alive ? Math.sin(actor.bob) * 1.2 : 0;
    const x = actor.x;
    const y = actor.y + bob;
    ctx.save();
    ctx.translate(x, y);
    if (actor.wobble > 0) ctx.rotate(Math.sin(elapsed * 24) * actor.wobble * .55);
    if (!actor.alive) ctx.globalAlpha = actor.speechTime > 0 ? .65 : .22;

    // Sombra y aro del personaje controlado.
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, 9, actor.kind === 'fat' ? 17 : actor.kind === 'broad' ? 16 : 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    if (actor.isPlayer && actor.alive) {
      ctx.strokeStyle = 'rgba(255,128,190,.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, actor.kind === 'fat' ? 21 : 16, 0, Math.PI * 2); ctx.stroke();
    }

    if (actor.kind === 'stick') {
      // Kirito: literalmente una figura de palitos.
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f5e7d9';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(0, 7);
      ctx.moveTo(0, -3); ctx.lineTo(-7, 2);
      ctx.moveTo(0, -3); ctx.lineTo(7, 2);
      ctx.moveTo(0, 7); ctx.lineTo(-5, 15);
      ctx.moveTo(0, 7); ctx.lineTo(5, 15);
      ctx.stroke();
      ctx.fillStyle = actor.skin;
      ctx.beginPath(); ctx.arc(0, -13, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#27212c'; ctx.beginPath(); ctx.arc(0, -15, 4.9, Math.PI, Math.PI * 2); ctx.fill();
    } else {
      // Piernas.
      ctx.fillStyle = actor.id === 'yohannis' ? '#294b48' : actor.id === 'mai' ? '#4b315f' : '#343a50';
      const legWidth = actor.kind === 'runner' ? 6 : actor.kind === 'fat' ? 7 : 4.5;
      ctx.beginPath(); ctx.roundRect(-legWidth - 1, 5, legWidth, 12, 3); ctx.fill();
      ctx.beginPath(); ctx.roundRect(1, 5, legWidth, 12, 3); ctx.fill();

      // Torso con siluetas particulares.
      ctx.fillStyle = actor.color;
      ctx.strokeStyle = 'rgba(15,12,22,.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (actor.kind === 'fat') {
        ctx.ellipse(0, 1, 17, 16, 0, 0, Math.PI * 2);
      } else if (actor.kind === 'broad') {
        // Espalda/hombros deliberadamente exagerados.
        ctx.moveTo(-16, -8); ctx.quadraticCurveTo(-19, -2, -13, 5);
        ctx.lineTo(-7, 10); ctx.lineTo(7, 10); ctx.lineTo(13, 5);
        ctx.quadraticCurveTo(19, -2, 16, -8); ctx.quadraticCurveTo(0, -16, -16, -8);
      } else if (actor.kind === 'runner') {
        ctx.ellipse(0, 1, 11, 14, 0, 0, Math.PI * 2);
      } else {
        ctx.roundRect(-9, -10, 18, 23, 6);
      }
      ctx.fill(); ctx.stroke();

      // Brazos/manos.
      ctx.strokeStyle = actor.skin;
      ctx.lineWidth = actor.kind === 'fat' ? 6 : actor.kind === 'broad' ? 4.8 : 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-7, -5); ctx.lineTo(-13, 5);
      ctx.moveTo(7, -5); ctx.lineTo(13, 5);
      ctx.stroke();

      // Cabeza y pelo.
      ctx.fillStyle = actor.skin;
      ctx.beginPath(); ctx.arc(0, -15, actor.kind === 'fat' ? 8.5 : 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = actor.kind === 'mai' ? '#281d35' : '#29232b';
      ctx.beginPath();
      if (actor.kind === 'mai') {
        ctx.arc(0, -17, 8.5, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.beginPath(); ctx.ellipse(7, -13, 3.2, 8, -.3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.arc(0, -17, 7.8, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      if (actor.kind === 'unlucky') {
        ctx.fillStyle = '#fff0be'; ctx.beginPath(); ctx.arc(0, -27, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6a5d6c'; ctx.font = '900 8px Inter'; ctx.textAlign = 'center'; ctx.fillText('?', 0, -24);
      }
    }

    if (actor.isPlayer && actor.alive) {
      ctx.fillStyle = '#fff';
      ctx.font = '900 8px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TÚ', 0, -34);
    }
    ctx.restore();

    if (actor.id === 'yhonatan' && actor.hazardTime > 0) {
      drawSpeech(actor.x, actor.y - 38, actor.hazardText, actor.speechTime > 0);
    } else if (!actor.alive && actor.speechTime > 0) {
      drawSpeech(actor.x, actor.y - 37, actor.hazardText || '¡AL VACÍO!', actor.id === 'yhonatan');
    }
  }

  function drawSpeech(x, y, text, emphasized) {
    ctx.save();
    ctx.font = emphasized ? '900 10px Inter, sans-serif' : '800 9px Inter, sans-serif';
    const width = Math.min(220, ctx.measureText(text).width + 18);
    const left = Math.max(4, Math.min(W - width - 4, x - width / 2));
    const top = Math.max(4, y - 17);
    ctx.fillStyle = emphasized ? '#fff0bc' : '#282235';
    ctx.strokeStyle = emphasized ? '#e7a84f' : '#8c7ba8';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(left, top, width, 24, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = emphasized ? '#3a2418' : '#f9f3ff';
    ctx.textAlign = 'center';
    ctx.fillText(text, left + width / 2, top + 15.5, width - 10);
    ctx.restore();
  }

  function drawActors() {
    actors.slice().sort((a, b) => a.y - b.y).forEach(drawAvatar);
  }

  function drawDecorations() {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    ctx.font = '700 8px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ENTRADA', 8, H - 9);
    ctx.textAlign = 'right';
    ctx.fillText(collected === 3 ? 'SALIDA ABIERTA' : 'SALIDA CERRADA', W - 8, 12);
    ctx.restore();
  }

  function render() {
    if (!maze) return;
    drawBackground();
    drawMaze();
    drawHole();
    drawRelicsAndExit();
    drawActors();
    drawDecorations();
  }

  function loop(timestamp) {
    if (gameState !== 'playing') return;
    const dt = Math.min(.035, Math.max(0, (timestamp - lastFrame) / 1000));
    lastFrame = timestamp;
    updateGame(dt);
    render();
    if (gameState === 'playing') requestAnimationFrame(loop);
  }

  function finishGame(won, message) {
    if (gameState !== 'playing') return;
    gameState = won ? 'won' : 'lost';
    endEyebrow.textContent = won ? 'MILAGRO ESTADÍSTICO' : 'FIN DE LA PARTIDA';
    endTitle.textContent = won ? '¡SALISTE DEL LABERINTO!' : 'EL LABERINTO COBRÓ OTRA VÍCTIMA';
    endMessage.textContent = message;
    endOverlay.classList.remove('hidden');
    statusText.textContent = won ? 'Escapaste' : 'Partida terminada';
    render();
  }

  function togglePause() {
    if (gameState === 'playing') {
      gameState = 'paused';
      pauseOverlay.classList.remove('hidden');
    } else if (gameState === 'paused') {
      gameState = 'playing';
      pauseOverlay.classList.add('hidden');
      lastFrame = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function returnToSetup() {
    gameState = 'menu';
    gameShell.classList.add('hidden');
    setup.classList.remove('hidden');
    endOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    Object.keys(keys).forEach((key) => { keys[key] = false; });
    buildCharacterCards();
  }

  function setKey(key, isDown) {
    const map = {
      ArrowUp: 'up', KeyW: 'up',
      ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right'
    };
    if (map[key]) {
      keys[map[key]] = isDown;
      return true;
    }
    return false;
  }

  window.addEventListener('keydown', (event) => {
    if (setKey(event.code, true)) event.preventDefault();
    if (event.code === 'Escape' && (gameState === 'playing' || gameState === 'paused')) togglePause();
  });
  window.addEventListener('keyup', (event) => {
    if (setKey(event.code, false)) event.preventDefault();
  });
  window.addEventListener('blur', () => Object.keys(keys).forEach((key) => { keys[key] = false; }));

  document.querySelectorAll('.control').forEach((button) => {
    const direction = button.dataset.dir;
    const press = (event) => { event.preventDefault(); keys[direction] = true; button.classList.add('pressed'); };
    const release = (event) => { event.preventDefault(); keys[direction] = false; button.classList.remove('pressed'); };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
  });

  startButton.addEventListener('click', startGame);
  pauseButton.addEventListener('click', togglePause);
  resumeButton.addEventListener('click', togglePause);
  restartButton.addEventListener('click', startGame);
  changeCharacterButton.addEventListener('click', returnToSetup);
  backButton.addEventListener('click', returnToSetup);

  buildCharacterCards();
})();
