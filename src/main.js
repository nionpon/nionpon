import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// ==========================================
// 1. Custom Cursor & Smooth Scrolling Init
// ==========================================
const cursor = document.querySelector('.custom-cursor');
let mouseX = 0, mouseY = 0;

document.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});

// Smooth cursor follow
gsap.ticker.add(() => {
  gsap.set(cursor, {
    x: mouseX,
    y: mouseY
  });
});

// Hover states for cursor
document.querySelectorAll('a, button, .board-slot, .pool-champ, .forum-card').forEach(el => {
  el.addEventListener('mouseenter', () => cursor.classList.add('hover'));
  el.addEventListener('mouseleave', () => cursor.classList.remove('hover'));
});


// ==========================================
// 2. Initial GSAP Animations (Awwwards Style)
// ==========================================

// Global fade up elements inside sections
const fadeElements = document.querySelectorAll('.fade-up');
fadeElements.forEach(el => {
  gsap.fromTo(el, 
    { y: 50, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      duration: 1,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: el,
        start: 'top 85%',
        toggleActions: 'play none none reverse'
      }
    }
  );
});


// ==========================================
// 3. Squad Builder Data Logic (TFT)
// ==========================================
// We will fetch from Community Dragon. If unavailable, we fallback to static data.
const CDRAGON_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/en_us.json';

let allChampions = [];
let traitIconMap = {}; // { traitName: iconUrl }
let traitDataMap = {}; // { traitName: { icon, thresholds: [minUnits, style] } }
let currentBoard = [];
const MAX_CHAMPS = 10;
const COST_COLORS = { 1: "cost-1", 2: "cost-2", 3: "cost-3", 4: "cost-4", 5: "cost-5", 7: "cost-7" };

// DOM Elements
const boardSlotsContainer = document.getElementById('board-slots');
const championPoolContainer = document.getElementById('champion-pool');
const countEl = document.getElementById('champ-count');
const goldCostEl = document.getElementById('gold-cost');
const searchInput = document.getElementById('champ-search');
const costBtns = document.querySelectorAll('.cost-btn');

async function initSquadBuilder() {
  // Initialize board slots (10 slots for 5x2)
  for (let i = 0; i < 10; i++) {
    const slot = document.createElement('div');
    slot.className = 'board-slot';
    slot.dataset.index = i;
    
    // Allow clicking on a filled slot to remove it
    slot.addEventListener('click', () => {
      if (slot.hasChildNodes()) {
        const champInSlot = currentBoard.find(c => c.slotIndex === i);
        if (champInSlot) {
            removeFromBoard(champInSlot.name);
        }
      }
    });

    boardSlotsContainer.appendChild(slot);
  }

  // Clear board
  document.getElementById('clear-board').addEventListener('click', () => {
    document.querySelectorAll('.board-slot').forEach(s => s.innerHTML = '');
    currentBoard = [];
    updateBoardStats();
  });

  try {
    const response = await fetch(CDRAGON_URL);
    const data = await response.json();
    
    // Get the highest active set number to get the latest TFT set champions
    const activeSetKeys = Object.keys(data.sets).filter(k => k !== 'mutator');
    const realLatestSetKey = activeSetKeys.reduce((a, b) => parseInt(a) > parseInt(b) ? a : b);
    
    // Non-playable units to explicitly exclude
    const EXCLUDE_NAMES = new Set([
      'Tibbers', 'MalzaharVoidling', 'Sand Soldier', 'Atakhan', 'Frozen Tower',
      'Void Grub', 'Gromp', 'Sentinel', 'Baby Sentinel', 'Brambleback',
      'Baby Brambleback', 'Dragon', 'Rift Herald', 'Piltover Invention',
      'Golem', 'Elder Dragon', 'Rift Scuttler', 'Training Dummy'
    ]);
    // Unlock conditions — champions that require specific in-game actions to appear
    // Source: Mobalytics / GAMES.GG (TFT Set 16)
    const UNLOCK_CONDITIONS = {
      'Bard': {
        label: 'Caretaker — Mở khóa',
        condition: 'Reroll shop 4 lần trước vòng đi chợ Stage 2.',
      },
      'Graves': {
        label: 'Bilgewater — Mở khóa',
        condition: 'Cho Twisted Fate cầm 2 trang bị khi chiến đấu.',
      },
      'Orianna': {
        label: 'Piltover — Mở khóa',
        condition: 'Cho 1 tướng Piltover bất kỳ cầm 2 trang bị.',
      },
      'Poppy': {
        label: 'Demacia/Yordle — Mở khóa',
        condition: 'Cho 1 tướng Demacia hoặc Yordle cầm 2 trang bị và hoàn thành 1 vòng chiến đấu.',
      },
      'Tryndamere': {
        label: 'Freljord — Mở khóa',
        condition: 'Cho Ashe cầm ít nhất 1 trang bị khi bắt đầu chiến đấu.',
      },
      'Yorick': {
        label: 'Shadow Isles — Mở khóa',
        condition: 'Cho Viego cầm ít nhất 1 trang bị khi bắt đầu chiến đấu.',
      },
    };
    // Set of unlockable names for quick lookup
    const UNLOCKABLES = new Set(Object.keys(UNLOCK_CONDITIONS));
    // Expose globally for champion card rendering
    window.__TFT_UNLOCK_CONDITIONS__ = UNLOCK_CONDITIONS;

    
    let rawChamps = data.sets[realLatestSetKey].champions.filter(c => {
      // Must have a name and tileIcon
      if (!c.name || !c.tileIcon) return false;
      // Must be a TFT16 unit
      if (!c.apiName || !c.apiName.startsWith('TFT16_')) return false;
      // Exclude known non-playable units
      if (EXCLUDE_NAMES.has(c.name.trim())) return false;
      // Must have traits OR be an unlockable
      const hasTraits = c.traits && c.traits.length > 0;
      const isUnlockable = UNLOCKABLES.has(c.name.trim());
      return hasTraits || isUnlockable;
    });
    
    // Note: special/unique champs keep their real cost — the lock badge on the card
    // indicates they have special acquisition conditions. No need to remap to cost 7.
    
    allChampions = rawChamps.sort((a, b) => a.cost - b.cost);
    
    // Build trait icon map + threshold map from set traits
    const setTraits = data.sets[realLatestSetKey].traits || [];
    setTraits.forEach(t => {
      if (t.name && t.icon) {
        const iconStr = t.icon.toLowerCase().replace('.tex', '.png').replace('.dds', '.png');
        const iconUrl = `https://raw.communitydragon.org/latest/game/${iconStr}`;
        traitIconMap[t.name] = iconUrl;
        // Deduplicate thresholds with same minUnits — keep the highest style
        // (e.g. Shurima 4-unit has both Gold style:5 and Prismatic style:6)
        const rawThresholds = (t.effects || []).map(e => ({
          min: e.minUnits,
          style: e.style,
          variables: e.variables || {}
        }));
        const seenMin = new Map();
        rawThresholds.forEach(th => {
          const existing = seenMin.get(th.min);
          if (!existing || th.style > existing.style) seenMin.set(th.min, th);
        });
        traitDataMap[t.name] = {
          icon: iconUrl,
          rawDesc: t.desc || '',
          thresholds: [...seenMin.values()].sort((a, b) => a.min - b.min)
        };
      }
    });
    
    renderChampionPool(allChampions);
    initMockBoard(); // Populate board with accurate standard comp


  } catch (error) {
    console.error("Failed to fetch from CDragon", error);
    championPoolContainer.innerHTML = '<div class="loading-state">Data connection error. Please try again.</div>';
  }
}

function renderChampionPool(champions) {
  championPoolContainer.innerHTML = '';
  
  const grouped = {};
  champions.forEach(c => {
    if(!grouped[c.cost]) grouped[c.cost] = [];
    grouped[c.cost].push(c);
  });
  
  const costs = Object.keys(grouped).map(Number).sort((a,b) => a - b);
  
  costs.forEach(cost => {
    const divider = document.createElement('div');
    divider.className = 'cost-divider' + (cost === 7 ? ' cost-divider-unlock' : '');
    divider.innerText = `${cost} Gold`; 
    championPoolContainer.appendChild(divider);
    
    const grid = document.createElement('div');
    grid.className = 'champion-pool-grid';
    
    grouped[cost].forEach(champ => {
      const iconSource = champ.tileIcon || champ.icon;
      let iconStr = iconSource.toLowerCase().replace('.dds', '.png').replace('.tex', '.png');
      const imgUrl = `https://raw.communitydragon.org/latest/game/${iconStr}`;

      const champDiv = document.createElement('div');
      champDiv.className = `pool-champ ${COST_COLORS[champ.cost] || 'cost-1'}`;
      champDiv.style.backgroundImage = `url(${imgUrl})`;
      champDiv.title = champ.name;
      champDiv.addEventListener('click', () => addToBoard(champ, imgUrl));

      // 🔒 Lock badge for unlockable champions
      const unlockInfo = (window.__TFT_UNLOCK_CONDITIONS__ || {})[champ.name.trim()];
      if (unlockInfo) {
        const lockBadge = document.createElement('div');
        lockBadge.className = 'champ-lock-badge';
        lockBadge.innerHTML = `
          <svg viewBox="0 0 24 24" fill="currentColor" width="10" height="10">
            <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
          </svg>`;
        lockBadge.title = unlockInfo.condition;
        champDiv.appendChild(lockBadge);

        // Rich tooltip on hover
        const tooltip = document.createElement('div');
        tooltip.className = 'champ-unlock-tooltip';
        tooltip.innerHTML = `<span class="unlock-label">${unlockInfo.label}</span>${unlockInfo.condition}`;
        champDiv.appendChild(tooltip);
      }

      // Trait icons overlay — bottom row, max 3
      const traits = champ.traits || [];
      if (traits.length > 0) {
        const traitBar = document.createElement('div');
        traitBar.className = 'champ-trait-bar';
        traits.slice(0, 3).forEach(traitName => {
          const iconUrl = traitIconMap[traitName];
          if (iconUrl) {
            const img = document.createElement('img');
            img.src = iconUrl;
            img.alt = traitName;
            img.title = traitName;
            img.className = 'trait-icon-small';
            traitBar.appendChild(img);
          }
        });
        champDiv.appendChild(traitBar);
      }

      grid.appendChild(champDiv);
    });
    
    championPoolContainer.appendChild(grid);
  });
}

function initMockBoard() {
  // Top tier endgame exact comp for latest set (10 champs)
  const compNames = ["Ornn", "Taric", "Garen", "Nautilus", "Kindred", "Azir", "Miss Fortune", "Lux", "Annie", "Zilean"];
  const compChamps = compNames.map(name => allChampions.find(c => c.name === name)).filter(Boolean);
  
  compChamps.forEach((champ, idx) => {
    const iconSource = champ.tileIcon || champ.icon;
    let iconStr = iconSource.toLowerCase().replace('.dds', '.png').replace('.tex', '.png');
    const imgUrl = `https://raw.communitydragon.org/latest/game/${iconStr}`;
    addToBoard(champ, imgUrl, idx);
  });
}

function removeFromBoard(champName) {
  const index = currentBoard.findIndex(c => c.name === champName);
  if (index !== -1) {
    const slotIndex = currentBoard[index].slotIndex;
    const slot = document.querySelector(`.board-slot[data-index="${slotIndex}"]`);
    if (slot) slot.innerHTML = '';
    currentBoard.splice(index, 1);
    updateBoardStats();
  }
}

function addToBoard(champ, imgUrl, forceIndex = null) {
  if (currentBoard.some(c => c.name === champ.name)) {
    removeFromBoard(champ.name);
    return;
  }
  if (currentBoard.length >= MAX_CHAMPS) return;

  let slot;
  if (forceIndex !== null) {
    slot = document.querySelector(`.board-slot[data-index="${forceIndex}"]`);
  } else {
    // Find first empty slot
    const emptySlots = Array.from(document.querySelectorAll('.board-slot')).filter(s => !s.hasChildNodes());
    if (emptySlots.length === 0) return;
    slot = emptySlots[0];
  }
  if (!slot || slot.hasChildNodes()) return; // just in case

  const slotIndex = parseInt(slot.dataset.index);

  const wrap = document.createElement('div');
  wrap.className = `champ-img-wrap ${COST_COLORS[champ.cost] || 'cost-1'}`;
  wrap.style.backgroundImage = `url(${imgUrl})`;
  
  // Remove button
  const rmBtn = document.createElement('button');
  rmBtn.className = 'remove-btn';
  rmBtn.innerHTML = '✖';
  wrap.appendChild(rmBtn);

  // Trait icons bar on the board card (same as pool)
  const boardTraits = champ.traits || [];
  if (boardTraits.length > 0) {
    const traitBar = document.createElement('div');
    traitBar.className = 'champ-trait-bar';
    boardTraits.slice(0, 3).forEach(traitName => {
      const iconUrl = traitIconMap[traitName];
      if (iconUrl) {
        const img = document.createElement('img');
        img.src = iconUrl;
        img.alt = traitName;
        img.title = traitName;
        img.className = 'trait-icon-small';
        traitBar.appendChild(img);
      }
    });
    wrap.appendChild(traitBar);
  }

  slot.appendChild(wrap);
  
  // Simple GSAP animation
  gsap.fromTo(wrap, { scale: 0, rotation: 180 }, { scale: 1, rotation: 0, duration: 0.4, ease: "back.out(1.7)" });

  currentBoard.push({ ...champ, slotIndex });
  updateBoardStats();
}

function updateBoardStats() {
  countEl.innerText = currentBoard.length;
  const cost = currentBoard.reduce((acc, c) => acc + c.cost, 0);
  gsap.to(goldCostEl, { innerHTML: cost, duration: 0.5, snap: { innerHTML: 1 } });
  updateSynergyPanel();
}

// Map CDragon `style` field → tier info
// style 1 = Bronze, 2-3 = Silver, 4-5 = Gold, 6+ = Prismatic
function getTierByStyle(style) {
  if (style >= 6) return { label: 'Prismatic', cls: 'syn-prismatic', order: 3 };
  if (style >= 4) return { label: 'Gold',      cls: 'syn-gold',      order: 2 };
  if (style >= 2) return { label: 'Silver',    cls: 'syn-silver',    order: 1 };
  return              { label: 'Bronze',    cls: 'syn-bronze',    order: 0 };
}

function updateSynergyPanel() {
  const container = document.getElementById('synergy-panel');
  if (!container) return;

  // Count each trait from board
  const counts = {};
  currentBoard.forEach(c => {
    (c.traits || []).forEach(t => {
      counts[t] = (counts[t] || 0) + 1;
    });
  });

  // Build active synergy entries: those that hit at least first threshold
  const active = [];
  Object.entries(counts).forEach(([traitName, count]) => {
    const data = traitDataMap[traitName];
    if (!data || data.thresholds.length === 0) return;
    // Find the highest active threshold index
    let activeTierIdx = -1;
    let activeTier = null;
    let nextMin = null;
    for (let i = 0; i < data.thresholds.length; i++) {
      if (count >= data.thresholds[i].min) {
        activeTier = data.thresholds[i];
        activeTierIdx = i;
      } else {
        if (nextMin === null) nextMin = data.thresholds[i].min;
        break;
      }
    }
    const tierInfo = (activeTierIdx >= 0 && activeTier) ? getTierByStyle(activeTier.style) : null;
    active.push({ traitName, count, activeTier, tierInfo, nextMin, icon: data.icon });
  });

  // Sort: active (highest tier order) first, then by count desc
  active.sort((a, b) => {
    const orderA = a.tierInfo ? a.tierInfo.order : -1;
    const orderB = b.tierInfo ? b.tierInfo.order : -1;
    if (orderB !== orderA) return orderB - orderA;
    return b.count - a.count;
  });

  container.innerHTML = active.length === 0
    ? '<div class="syn-empty">Add champions to see synergies</div>'
    : '';

  active.forEach(({ traitName, count, activeTier, tierInfo, nextMin, icon }) => {
    const row = document.createElement('div');
    row.className = 'syn-row' + (tierInfo ? ` ${tierInfo.cls}` : ' syn-inactive');
    row.style.cursor = 'pointer';
    row.title = 'Click to see trait details';

    const badge = document.createElement('span');
    badge.className = 'syn-badge';
    badge.innerText = count;
    row.appendChild(badge);

    if (icon) {
      const img = document.createElement('img');
      img.src = icon;
      img.alt = traitName;
      img.className = 'syn-trait-icon';
      row.appendChild(img);
    }

    const label = document.createElement('span');
    label.className = 'syn-label';
    label.innerText = traitName;
    row.appendChild(label);

    if (nextMin) {
      const hint = document.createElement('span');
      hint.className = 'syn-next';
      hint.innerText = `/${nextMin}`;
      row.appendChild(hint);
    }

    // Click → open trait detail popup
    row.addEventListener('click', () => showTraitPopup(traitName, count));
    container.appendChild(row);
  });
}

// ── Trait Description Helpers ────────────────────

// Resolve @VarName@ or @VarName*math@ tokens safely
function resolveVariables(template, variables) {
  const lowerVars = {};
  for (const k in variables) {
    lowerVars[k.toLowerCase()] = variables[k];
  }

  return template.replace(/@([^@]+)@/g, (_, expr) => {
    expr = expr.trim();
    if (expr.toLowerCase().startsWith('tft')) return ''; // Skip TFTUnitProperty, etc

    let mathExpr = expr.toLowerCase();
    const varNames = Object.keys(lowerVars).sort((a, b) => b.length - a.length);
    for (const v of varNames) {
      if (mathExpr.includes(v)) {
        let val = lowerVars[v] || 0;
        mathExpr = mathExpr.split(v).join(val);
      }
    }

    try {
      if (/^[0-9.+\-*/\s()]+$/.test(mathExpr)) {
        const result = new Function(`return ${mathExpr}`)();
        if (isNaN(result) || result === null) return '';
        let numObj = parseFloat(result);
        return (Number.isInteger(numObj) ? numObj : Math.round(numObj * 10) / 10).toString();
      }
    } catch (e) {}

    return '';
  });
}

function injectStatIcons(text) {
  if (!text) return '';

  // SVG paths reused across icons
  const SVG = {
    heart:    'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    shield:   'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z',
    shieldmr: 'M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm0 2.25l6.5 2.44v4.4c0 4.19-2.82 8.1-6.5 9.06C8.82 19.09 5.5 15.18 5.5 11V5.69L12 4.25z',
    bolt:     'M13 3l-2 10h4l-2 10 7-12h-4l3-8z',
    sword:    'M14.06 9.02l.92.92L5.92 19H5v-.92l9.06-9.06M17.66 3c-.25 0-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.2-.2-.45-.29-.71-.29zm-3.6 3.19L3 17.25V21h3.75L17.81 9.94l-3.75-3.75z',
    star4:    'M12 2L9.5 8.5 3 11l6.5 2.5L12 22l2.5-8.5L21 11l-6.5-2.5L12 2z',
    speed:    'M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z',
    crit:     'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
    drop:     'M12 2c-5.33 4.55-8 8.48-8 11.8 0 4.98 3.8 8.2 8 8.2s8-3.22 8-8.2c0-3.32-2.67-7.25-8-11.8z',
    hourglass:'M6 2v6l2.5 2.5L6 13v6c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2v-6l-2.5-2.5L18 8V2H6zm6 11.5L14.5 16h-5L12 13.5z',
    vamp:     'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9-4.03-9-9-9zm1 13h-2v-2h2v2zm0-4h-2l-.5-6h3l-.5 6z',
    snake:    'M12 3a9 9 0 0 0-9 9c0 4.97 4.03 9 9 9s9-4.03 9-9-4.03-9-9-9zm0 16c-3.86 0-7-3.14-7-7s3.14-7 7-7 7 3.14 7 7-3.14 7-7 7zm1-11h-2v3H8v2h3v3h2v-3h3v-2h-3z',
    soul:     'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z',
    leaf:     'M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20c9 0 16-8 13-18-3 5-6 6-11 4.5',
  };

  // Build icon HTML helper
  const ico = (cls, path) =>
    `<span class="stat-icon ${cls}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="${path}"/></svg></span>`;

  // Complete map: ALL %i:xxx% keys from CDragon (lowercased) → icon HTML
  const iconMap = {
    // ── Health ─────────────────────────────
    'scalehealth':   ico('health', SVG.heart),
    'health':        ico('health', SVG.heart),

    // ── Armor ──────────────────────────────
    'scalearmor':    ico('armor', SVG.shield),
    'armor':         ico('armor', SVG.shield),

    // ── Magic Resist ───────────────────────
    'scalemr':       ico('mr', SVG.shieldmr),
    'magicresist':   ico('mr', SVG.shieldmr),
    'magic resist':  ico('mr', SVG.shieldmr),

    // ── Ability Power ──────────────────────
    'scaleap':       ico('ap', SVG.bolt),
    'abilitypower':  ico('ap', SVG.bolt),
    'ability power': ico('ap', SVG.bolt),

    // ── Attack Damage ──────────────────────
    'scalead':       ico('ad', SVG.sword),
    'attackdamage':  ico('ad', SVG.sword),
    'attack damage': ico('ad', SVG.sword),

    // ── Attack Speed ───────────────────────
    'scaleas':       ico('as', SVG.speed),
    'attackspeed':   ico('as', SVG.speed),
    'attack speed':  ico('as', SVG.speed),

    // ── Damage Amplification ───────────────
    'scaleda':       ico('da', SVG.star4),
    'damageamp':     ico('da', SVG.star4),
    'damage amp':    ico('da', SVG.star4),

    // ── Damage Reduction ───────────────────
    'scaledr':       ico('dr', SVG.shield),
    'damagereduce':  ico('dr', SVG.shield),

    // ── Crit Chance ────────────────────────
    'scalecrit':     ico('crit', SVG.crit),
    'critchance':    ico('crit', SVG.crit),
    'crit chance':   ico('crit', SVG.crit),

    // ── Crit Multiplier ────────────────────
    'scalecritMult': ico('crit', SVG.crit),
    'scalecritm':    ico('crit', SVG.crit),
    'scalecritult':  ico('crit', SVG.crit),

    // ── Spell Vamp / Omni ──────────────────
    'scaleSV':       ico('sv', SVG.vamp),
    'scalesv':       ico('sv', SVG.vamp),
    'spelLvamp':     ico('sv', SVG.vamp),
    'spell vamp':    ico('sv', SVG.vamp),
    'omnivamp':      ico('sv', SVG.vamp),
    'omni vamp':     ico('sv', SVG.vamp),

    // ── Ixtal / Serpents / Souls ───────────
    'set16ixtal':    ico('ixtal', SVG.leaf),
    'scaleserpents': ico('serpent', SVG.snake),
    'scalesouls':    ico('soul', SVG.soul),
    'serpents':      ico('serpent', SVG.snake),
    'souls':         ico('soul', SVG.soul),

    // ── Mana ───────────────────────────────
    'mana':          ico('mana', SVG.drop),

    // ── Duration / Stun ────────────────────
    'staunduration': ico('stun', SVG.hourglass),
  };

  // Convert <status>Armor</status> → icon + label
  let s = text.replace(/<status>([^<]+)<\/status>/gi, (_, p1) => {
    const key = p1.toLowerCase().replace(/\s+/g, ' ').trim();
    const html = iconMap[key];
    if (html) return html + ` <span class="stat-text">${p1}</span>`;
    return `<span class="stat-text">${p1}</span>`;
  });

  // Convert %i:scaleArmor% → icon
  s = s.replace(/%i:([A-Za-z0-9_]+)%/g, (_, p1) => {
    const key = p1.toLowerCase();
    return iconMap[key] || '';
  });

  return s;
}


// Extract the main intro description (before threshold rows)
function getMainDesc(rawDesc) {
  if (!rawDesc) return '';
  // Split off <row> and <expandRow> blocks completely
  let s = rawDesc.replace(/<(row|expandRow)>[\s\S]*?<\/(row|expandRow)>/gi, ' ');
  // Strip <ShowIfCustom.xxx> and <rules> blocks including their content
  s = s.replace(/<ShowIfCustom[^>]*>[\s\S]*?<\/ShowIfCustom[^>]*>/gi, '');
  s = s.replace(/<rules[^>]*>[\s\S]*?<\/rules[^>]*>/gi, '');
  // Strip <ShowIf.xxx> TAG SHELLS but keep the inner text (game content inside them is real)
  s = s.replace(/<ShowIf[^>]*>/gi, '').replace(/<\/ShowIf[^>]*>/gi, '');
  
  // Inject icons first (before wiping other HTML)
  s = injectStatIcons(s);

  // Strip all remaining HTML/XML tags except our injected spans/svgs
  s = s.replace(/<(?!span|\/span|svg|\/svg|path)[^>]+>/gi, ' ');
  
  s = s.replace(/&nbsp;/g, ' ').replace(/&br;/gi, ' ');
  // Resolve any inline @var@ tokens that slipped through (trait-level vars not resolved here)
  s = s.replace(/@([^@]+)@/g, '')
       .replace(/\{[a-f0-9]+\}/gi, '');
  
  // Remove all (...) including empty ones
  s = s.replace(/\([^)]*\)/g, '');
  // Clean stray % symbols
  s = s.replace(/(?<!\d\s*)%/g, '');
  return s.replace(/\s{2,}/g, ' ').replace(/^[,\s:.]+|[,\s:.]+$/g, '').trim();
}

// Extract per-threshold row templates from rawDesc
// Must capture full content (including nested tags like <ShowIf.xxx>) inside <row>...</row>
function getThresholdDescs(rawDesc) {
  const rows = [];
  const rowRegex = /<row>([\s\S]*?)<\/row>/gi;
  let m;
  while ((m = rowRegex.exec(rawDesc)) !== null) {
    rows.push(m[1]);
  }
  return rows;
}

// ── Trait Detail Popup ─────────────────────────────
function showTraitPopup(traitName, currentCount) {
  const data = traitDataMap[traitName];
  if (!data) return;

  document.getElementById('trait-popup')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'trait-popup';
  overlay.className = 'trait-popup-overlay';
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

  const box = document.createElement('div');
  box.className = 'trait-popup-box';

  // ── Header ─────────────────────────────
  const header = document.createElement('div');
  header.className = 'trait-popup-header';

  if (data.icon) {
    const ico = document.createElement('img');
    ico.src = data.icon;
    ico.className = 'trait-popup-icon';
    header.appendChild(ico);
  }

  const titleEl = document.createElement('h3');
  titleEl.className = 'trait-popup-title';
  titleEl.innerText = traitName;
  header.appendChild(titleEl);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'trait-popup-close';
  closeBtn.innerHTML = '&times;';
  closeBtn.addEventListener('click', () => overlay.remove());
  header.appendChild(closeBtn);
  box.appendChild(header);

  // ── Clean Description ───────────────────
  const mainDesc = getMainDesc(data.rawDesc);
  if (mainDesc) {
    const desc = document.createElement('p');
    desc.className = 'trait-popup-desc';
    desc.innerHTML = mainDesc; // innerHTML so stat icons (SVGs) render correctly
    box.appendChild(desc);
  }

  // Parse per-threshold row templates
  const threshRowTemplates = getThresholdDescs(data.rawDesc);

  // ── Threshold Rows ──────────────────────
  const thresholdsEl = document.createElement('div');
  thresholdsEl.className = 'trait-popup-thresholds';

  // Find which threshold is currently active (highest met)
  const activeIdx = data.thresholds.reduce((best, t, i) =>
    currentCount >= t.min ? i : best, -1);

  data.thresholds.forEach(({ min, style, variables }, threshIdx) => {
    const tierInfo = getTierByStyle(style);
    const isActive = currentCount >= min;
    const isCurrentTier = threshIdx === activeIdx;

    const row = document.createElement('div');
    row.className = 'trait-thresh-row'
      + (isCurrentTier ? ' thresh-current' : isActive ? ' thresh-past' : ' thresh-inactive');

    // Tier colour bar on left
    const bar = document.createElement('span');
    bar.className = `thresh-bar ${tierInfo.cls}`;
    row.appendChild(bar);

    // Count badge
    const countBadge = document.createElement('span');
    countBadge.className = 'thresh-count';
    countBadge.innerText = min;
    row.appendChild(countBadge);

    // Tier label pill
    const pill = document.createElement('span');
    pill.className = `thresh-pill ${tierInfo.cls}`;
    pill.innerText = tierInfo.label;
    row.appendChild(pill);

    // Per-threshold resolved stat text (from <row> templates + variables)
    let rowTemplate = threshRowTemplates[threshIdx];
    if (!rowTemplate && data.rawDesc) {
      // Fallback if no <row> but we have an <expandRow>
      const expandMatch = /<expandRow>([\s\S]*?)<\/expandRow>/gi.exec(data.rawDesc);
      if (expandMatch) rowTemplate = expandMatch[1];
    }

    if (rowTemplate && variables) {
      let resolved = resolveVariables(rowTemplate, variables)
        // Strip <ShowIfCustom> and <rules> blocks (event-specific content) inside rows
        .replace(/<ShowIfCustom[^>]*>[\s\S]*?<\/ShowIfCustom[^>]*>/gi, '')
        .replace(/<rules[^>]*>[\s\S]*?<\/rules[^>]*>/gi, '')
        // Strip <ShowIf.xxx> TAG SHELLS but keep inner content (real game text)
        .replace(/<ShowIf[^>]*>/gi, '').replace(/<\/ShowIf[^>]*>/gi, '');
        
      resolved = injectStatIcons(resolved)
        // Strip remaining xml tags, icon placeholders, etc (skip svg/span)
        .replace(/<(?!span|\/span|svg|\/svg|path)[^>]+>/gi, ' ')
        .replace(/%i:[^%]+%/g, '')
        .replace(/@[^@]+@/g, '')
        // Clean up all (...) logic
        .replace(/\([^)]*\)/g, '')
        // Clean up stray commas / spaces / colons
        .replace(/,\s*,/g, ',')
        .replace(/^[,\s:]+|[,\s:]+$/g, '')
        // Clear empty % symbols without numbers before them
        .replace(/(?<!\d\s*)%/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (resolved) {
        const statEl = document.createElement('span');
        statEl.className = 'thresh-stat';
        statEl.innerHTML = resolved;
        row.appendChild(statEl);
      }
    }

    // Status indicator (right)
    const right = document.createElement('span');
    right.className = 'thresh-right';
    if (isCurrentTier) {
      right.innerHTML = `<span class="thresh-active-tag">✓ Active</span>`;
    } else if (!isActive) {
      const need = min - currentCount;
      right.innerHTML = `<span class="thresh-need">+${need} needed</span>`;
    } else {
      right.innerHTML = `<span class="thresh-done">✓</span>`;
    }
    row.appendChild(right);

    thresholdsEl.appendChild(row);
  });

  box.appendChild(thresholdsEl);

  // ── Current count footer ────────────────
  const footer = document.createElement('div');
  footer.className = 'trait-popup-footer';
  footer.innerText = `You have ${currentCount} ${traitName} champion${currentCount !== 1 ? 's' : ''} on the board`;
  box.appendChild(footer);

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  gsap.fromTo(box,
    { scale: 0.88, opacity: 0, y: 10 },
    { scale: 1, opacity: 1, y: 0, duration: 0.25, ease: 'back.out(1.7)' }
  );
}

// Filters logic
searchInput.addEventListener('input', (e) => {
  const val = e.target.value.toLowerCase();
  const activeCostBtn = document.querySelector('.cost-btn.active');
  const activeCost = activeCostBtn.dataset.cost;
  
  filterPool(val, activeCost);
});

costBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    costBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    filterPool(searchInput.value.toLowerCase(), btn.dataset.cost);
  });
});

function filterPool(searchStr, cost) {
  const unlockConditions = window.__TFT_UNLOCK_CONDITIONS__ || {};
  const filtered = allChampions.filter(c => {
    const matchName = c.name.toLowerCase().includes(searchStr);
    let matchCost;
    if (cost === 'all') {
      matchCost = true;
    } else if (cost === 'special') {
      matchCost = !!unlockConditions[c.name.trim()];
    } else {
      matchCost = c.cost === parseInt(cost);
    }
    return matchName && matchCost;
  });
  renderChampionPool(filtered);
}


// ==========================================
// 4. Champion Tier List Table (CTL)
// ==========================================

// ─── Static Champion Data ─────────────────────────────────────────────────────
const CDN_CHAMP  = 'https://cdn.metatft.com/file/metatft/champions/';
const CDN_ITEM   = 'https://cdn.metatft.com/file/metatft/items/';

const UNITS_DATA = [
  // ── S TIER ──
  { id:'baronnashor',   name:'Baron Nashor',    cost:7, tier:'S', avgPlace:2.78, winRate:30.9, frequency:82367,   freqPct:1.5,  imgKey:'tft16_baronnashor',   items:[{name:"Morellonomicon",key:"tft_item_morellonomicon"},{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Nashor's Tooth",key:"tft_item_nashorsfang"},{name:"Jeweled Gauntlet",key:"tft_item_jeweledgauntlet"},{name:"Hextech Gunblade",key:"tft_item_hextechgunblade"}] },
  { id:'sylas',         name:'Sylas',           cost:7, tier:'S', avgPlace:3.03, winRate:28.6, frequency:499704,  freqPct:9.4,  imgKey:'tft16_sylas',         items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"},{name:"Bramble Vest",key:"tft_item_bramblevest"},{name:"Dragon's Claw",key:"tft_item_dragonsclaw"},{name:"Gargoyle Stoneplate",key:"tft_item_gargoylestoneplate"}] },
  { id:'renekton',      name:'Renekton',        cost:7, tier:'S', avgPlace:3.09, winRate:29.0, frequency:111905,  freqPct:2.1,  imgKey:'tft16_renekton',      items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Bloodthirster",key:"tft_item_bloodthirster"},{name:"Titans Resolve",key:"tft_item_titansresolve"},{name:"Edge of Night",key:"tft_item_edgeofnight"},{name:"Sterak's Gage",key:"tft_item_steraksgage"}] },
  { id:'ziggs',         name:'Ziggs',           cost:5, tier:'S', avgPlace:3.17, winRate:23.0, frequency:363502,  freqPct:6.8,  imgKey:'tft16_ziggs',         items:[{name:"Morellonomicon",key:"tft_item_morellonomicon"},{name:"Ionic Spark",key:"tft_item_ionicspark"},{name:"Spear of Shojin",key:"tft_item_spearofshojin"},{name:"Hextech Gunblade",key:"tft_item_hextechgunblade"}] },
  { id:'volibear',      name:'Volibear',        cost:5, tier:'S', avgPlace:3.45, winRate:21.5, frequency:796107,  freqPct:14.9, imgKey:'tft16_volibear',      items:[{name:"Bloodthirster",key:"tft_item_bloodthirster"},{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Sterak's Gage",key:"tft_item_steraksgage"},{name:"Titans Resolve",key:"tft_item_titansresolve"}] },
  { id:'ryze',          name:'Ryze',            cost:5, tier:'S', avgPlace:3.55, winRate:21.8, frequency:295753,  freqPct:5.5,  imgKey:'tft16_ryze',          items:[{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Jeweled Gauntlet",key:"tft_item_jeweledgauntlet"},{name:"Morellonomicon",key:"tft_item_morellonomicon"},{name:"Spear of Shojin",key:"tft_item_spearofshojin"}] },
  { id:'lucianandsenna',name:'Lucian & Senna',  cost:5, tier:'S', avgPlace:3.67, winRate:20.1, frequency:503162,  freqPct:9.4,  imgKey:'tft16_lucianandsenna',items:[{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Spear of Shojin",key:"tft_item_spearofshojin"},{name:"Hextech Gunblade",key:"tft_item_hextechgunblade"},{name:"Bloodthirster",key:"tft_item_bloodthirster"}] },
  { id:'kindred',       name:'Kindred',         cost:4, tier:'S', avgPlace:3.68, winRate:19.0, frequency:528957,  freqPct:9.9,  imgKey:'tft16_kindred',       items:[{name:"Bloodthirster",key:"tft_item_bloodthirster"},{name:"Titan's Resolve",key:"tft_item_titansresolve"},{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Rapid Firecannon",key:"tft_item_rapidfirecannon"}] },
  { id:'fiddlesticks',  name:'Fiddlesticks',    cost:4, tier:'S', avgPlace:3.69, winRate:19.5, frequency:565743,  freqPct:10.6, imgKey:'tft16_fiddlesticks',  items:[{name:"Morellonomicon",key:"tft_item_morellonomicon"},{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Jeweled Gauntlet",key:"tft_item_jeweledgauntlet"},{name:"Spear of Shojin",key:"tft_item_spearofshojin"}] },
  { id:'shyvana',       name:'Shyvana',         cost:4, tier:'S', avgPlace:3.71, winRate:21.4, frequency:956609,  freqPct:17.9, imgKey:'tft16_shyvana',       items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"},{name:"Titans Resolve",key:"tft_item_titansresolve"},{name:"Ionic Spark",key:"tft_item_ionicspark"}] },
  { id:'ornn',          name:'Ornn',            cost:5, tier:'S', avgPlace:3.95, winRate:18.3, frequency:992914,  freqPct:18.6, imgKey:'tft16_ornn',          items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Gargoyle Stoneplate",key:"tft_item_gargoylestoneplate"},{name:"Bramble Vest",key:"tft_item_bramblevest"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"}] },
  // ── A TIER ──
  { id:'ambessa',       name:'Ambessa',         cost:5, tier:'A', avgPlace:4.12, winRate:16.7, frequency:604284,  freqPct:11.3, imgKey:'tft16_ambessa',       items:[{name:"Bloodthirster",key:"tft_item_bloodthirster"},{name:"Titans Resolve",key:"tft_item_titansresolve"},{name:"Sterak's Gage",key:"tft_item_steraksgage"},{name:"Guardian Angel",key:"tft_item_guardianangel"}] },
  { id:'kalista',       name:'Kalista',         cost:4, tier:'A', avgPlace:4.28, winRate:10.2, frequency:326833,  freqPct:6.1,  imgKey:'tft16_kalista',       items:[{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Rapid Firecannon",key:"tft_item_rapidfirecannon"},{name:"Last Whisper",key:"tft_item_lastwhisper"},{name:"Infinity Edge",key:"tft_item_infinityedge"}] },
  { id:'yone',          name:'Yone',            cost:4, tier:'A', avgPlace:4.28, winRate:11.0, frequency:347353,  freqPct:6.5,  imgKey:'tft16_yone',          items:[{name:"Infinity Edge",key:"tft_item_infinityedge"},{name:"Bloodthirster",key:"tft_item_bloodthirster"},{name:"Guardian Angel",key:"tft_item_guardianangel"},{name:"Last Whisper",key:"tft_item_lastwhisper"}] },
  { id:'darius',        name:'Darius',          cost:3, tier:'A', avgPlace:4.29, winRate:14.3, frequency:557643,  freqPct:10.5, imgKey:'tft16_darius',        items:[{name:"Bloodthirster",key:"tft_item_bloodthirster"},{name:"Titans Resolve",key:"tft_item_titansresolve"},{name:"Sterak's Gage",key:"tft_item_steraksgage"},{name:"Warmog's Armor",key:"tft_item_warmogsarmor"}] },
  { id:'anivia',        name:'Anivia',          cost:4, tier:'A', avgPlace:4.30, winRate:18.0, frequency:390014,  freqPct:7.3,  imgKey:'tft16_anivia',        items:[{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Jeweled Gauntlet",key:"tft_item_jeweledgauntlet"},{name:"Hextech Gunblade",key:"tft_item_hextechgunblade"}] },
  { id:'seraphine',     name:'Seraphine',       cost:2, tier:'A', avgPlace:4.33, winRate:12.3, frequency:750524,  freqPct:14.1, imgKey:'tft16_seraphine',     items:[{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Ionic Spark",key:"tft_item_ionicspark"},{name:"Hextech Gunblade",key:"tft_item_hextechgunblade"}] },
  { id:'ashe',          name:'Ashe',            cost:3, tier:'A', avgPlace:4.36, winRate:14.2, frequency:371698,  freqPct:7.0,  imgKey:'tft16_ashe',          items:[{name:"Rapid Firecannon",key:"tft_item_rapidfirecannon"},{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Last Whisper",key:"tft_item_lastwhisper"},{name:"Infinity Edge",key:"tft_item_infinityedge"}] },
  { id:'jinx',          name:'Jinx',            cost:3, tier:'A', avgPlace:4.37, winRate:8.6,  frequency:407363,  freqPct:7.6,  imgKey:'tft16_jinx',          items:[{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Rapid Firecannon",key:"tft_item_rapidfirecannon"},{name:"Infinity Edge",key:"tft_item_infinityedge"}] },
  { id:'teemo',         name:'Teemo',           cost:2, tier:'A', avgPlace:4.38, winRate:15.3, frequency:455930,  freqPct:8.6,  imgKey:'tft16_teemo',         items:[{name:"Morellonomicon",key:"tft_item_morellonomicon"},{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Ionic Spark",key:"tft_item_ionicspark"}] },
  // ── B TIER ──
  { id:'draven',        name:'Draven',          cost:3, tier:'B', avgPlace:4.41, winRate:13.6, frequency:579572,  freqPct:10.9, imgKey:'tft16_draven',        items:[{name:"Infinity Edge",key:"tft_item_infinityedge"},{name:"Last Whisper",key:"tft_item_lastwhisper"},{name:"Quicksilver",key:"tft_item_quicksilver"},{name:"Bloodthirster",key:"tft_item_bloodthirster"}] },
  { id:'sejuani',       name:'Sejuani',         cost:3, tier:'B', avgPlace:4.41, winRate:14.5, frequency:718520,  freqPct:13.5, imgKey:'tft16_sejuani',       items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"},{name:"Bramble Vest",key:"tft_item_bramblevest"}] },
  { id:'leblanc',       name:'LeBlanc',         cost:2, tier:'B', avgPlace:4.43, winRate:12.7, frequency:429593,  freqPct:8.1,  imgKey:'tft16_leblanc',       items:[{name:"Jeweled Gauntlet",key:"tft_item_jeweledgauntlet"},{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Hextech Gunblade",key:"tft_item_hextechgunblade"}] },
  { id:'yorick',        name:'Yorick',          cost:4, tier:'B', avgPlace:4.43, winRate:9.7,  frequency:326634,  freqPct:6.1,  imgKey:'tft16_yorick',        items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"},{name:"Bramble Vest",key:"tft_item_bramblevest"}] },
  { id:'aurelionsol',   name:'Aurelion Sol',    cost:4, tier:'B', avgPlace:4.46, winRate:14.3, frequency:343768,  freqPct:6.4,  imgKey:'tft16_aurelionsol',   items:[{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Ionic Spark",key:"tft_item_ionicspark"},{name:"Jeweled Gauntlet",key:"tft_item_jeweledgauntlet"}] },
  { id:'lux',           name:'Lux',             cost:3, tier:'B', avgPlace:4.48, winRate:11.5, frequency:403851,  freqPct:7.6,  imgKey:'tft16_lux',           items:[{name:"Rabadon's Deathcap",key:"tft_item_rabadonsdeathcap"},{name:"Morellonomicon",key:"tft_item_morellonomicon"},{name:"Ionic Spark",key:"tft_item_ionicspark"}] },
  // ── C TIER ──
  { id:'vayne',         name:'Vayne',           cost:2, tier:'C', avgPlace:4.60, winRate:9.8,  frequency:287341,  freqPct:5.4,  imgKey:'tft16_vayne',         items:[{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Rapid Firecannon",key:"tft_item_rapidfirecannon"},{name:"Last Whisper",key:"tft_item_lastwhisper"}] },
  { id:'leona',         name:'Leona',           cost:1, tier:'C', avgPlace:4.68, winRate:11.1, frequency:892410,  freqPct:16.7, imgKey:'tft16_leona',         items:[{name:"Bramble Vest",key:"tft_item_bramblevest"},{name:"Gargoyle Stoneplate",key:"tft_item_gargoylestoneplate"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"}] },
  { id:'jarvan',        name:'Jarvan IV',       cost:2, tier:'C', avgPlace:4.71, winRate:8.4,  frequency:448295,  freqPct:8.4,  imgKey:'tft16_jarvaniv',      items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Bramble Vest",key:"tft_item_bramblevest"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"}] },
  { id:'chogath',       name:"Cho'Gath",        cost:1, tier:'C', avgPlace:4.78, winRate:7.2,  frequency:531027,  freqPct:9.9,  imgKey:'tft16_chogath',       items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Dragon's Claw",key:"tft_item_dragonsclaw"},{name:"Gargoyle Stoneplate",key:"tft_item_gargoylestoneplate"}] },
  // ── D TIER ──
  { id:'poppy',         name:'Poppy',           cost:1, tier:'D', avgPlace:4.90, winRate:6.1,  frequency:619482,  freqPct:11.6, imgKey:'tft16_poppy',         items:[{name:"Warmog's Armor",key:"tft_item_warmogsarmor"},{name:"Bramble Vest",key:"tft_item_bramblevest"},{name:"Sunfire Cape",key:"tft_item_sunfirecape"}] },
  { id:'tristana',      name:'Tristana',        cost:1, tier:'D', avgPlace:4.97, winRate:5.8,  frequency:507124,  freqPct:9.5,  imgKey:'tft16_tristana',      items:[{name:"Guinsoo's Rageblade",key:"tft_item_guinsoosrageblade"},{name:"Rapid Firecannon",key:"tft_item_rapidfirecannon"},{name:"Last Whisper",key:"tft_item_lastwhisper"}] },
];

// ─── CTL State ───────────────────────────────────────────────────────────────
const ctlState = {
  sortBy: 'avgPlace',
  sortDir: 'asc',
  searchQuery: '',
  activeCosts: new Set(['all']),
  units: [...UNITS_DATA],
};

// ─── CTL DOM ─────────────────────────────────────────────────────────────────
const ctlTbody = document.getElementById('ctl-tbody');
const ctlSearchInput = document.getElementById('ctl-search-input');

// ─── Formatting helpers ───────────────────────────────────────────────────────
function ctlFmtFreq(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 1000)    return (n / 1000).toFixed(1) + 'K';
  return n.toLocaleString();
}
function ctlAvgClass(v) {
  if (v <= 3.5) return 'ctl-avgplace-good';
  if (v <= 4.0) return 'ctl-avgplace-ok';
  if (v <= 4.5) return 'ctl-avgplace-bad';
  return 'ctl-avgplace-worst';
}
function ctlWrClass(p) {
  if (p >= 20) return 'ctl-winrate-high';
  if (p >= 12) return 'ctl-winrate-med';
  return 'ctl-winrate-low';
}

// ─── Render single unit row ───────────────────────────────────────────────────
function ctlRenderRow(unit) {
  const tr = document.createElement('tr');
  const imgUrl = `${CDN_CHAMP}${unit.imgKey}.png`;

  // Items HTML
  const itemsHtml = unit.items.slice(0, 5).map(item => {
    const itemUrl = `${CDN_ITEM}${item.key}.png`;
    return `<div class="ctl-tooltip-wrapper">
      <img src="${itemUrl}" alt="${item.name}" class="ctl-item-icon" loading="lazy"
           onerror="this.src='https://ddragon.leagueoflegends.com/cdn/img/item/3001.png'; this.onerror=null;">
      <div class="ctl-tooltip-popup">${item.name}</div>
    </div>`;
  }).join('');

  tr.innerHTML = `
    <td>
      <div class="ctl-unit-cell">
        <div class="ctl-unit-portrait cost-${unit.cost}">
          <img src="${imgUrl}" alt="${unit.name}" loading="lazy"
               onerror="this.src='https://ddragon.leagueoflegends.com/cdn/14.7.1/img/champion/${unit.name.replace(/[^a-zA-Z]/g,'')}.png'; this.onerror=null;">
        </div>
        <span class="ctl-unit-name">${unit.name}</span>
      </div>
    </td>
    <td><span class="ctl-tier-badge ctl-tier-${unit.tier}">${unit.tier}</span></td>
    <td><span class="${ctlAvgClass(unit.avgPlace)}">${unit.avgPlace.toFixed(2)}</span></td>
    <td><span class="${ctlWrClass(unit.winRate)}">${unit.winRate.toFixed(1)}%</span></td>
    <td>
      <div class="ctl-freq-cell">
        <span class="ctl-freq-number">${ctlFmtFreq(unit.frequency)}</span>
        <span class="ctl-freq-pct">${unit.freqPct}%</span>
      </div>
    </td>
    <td><div class="ctl-items-cell">${itemsHtml}</div></td>
  `;
  return tr;
}

// ─── Tier section header row ──────────────────────────────────────────────────
function ctlRenderTierHeader(tier) {
  const labels = { S:'S TIER — Dominating', A:'A TIER — Strong', B:'B TIER — Solid', C:'C TIER — Average', D:'D TIER — Weak' };
  const tr = document.createElement('tr');
  tr.className = 'ctl-tier-section-header';
  tr.innerHTML = `<td colspan="6">${labels[tier] || tier}</td>`;
  return tr;
}

// ─── Main render ─────────────────────────────────────────────────────────────
function ctlRenderTable() {
  if (!ctlTbody) return;
  ctlTbody.innerHTML = '';

  const query = ctlState.searchQuery.toLowerCase();
  const activeAll = ctlState.activeCosts.has('all');

  let units = ctlState.units.filter(u => {
    if (!activeAll && !ctlState.activeCosts.has(u.cost)) return false;
    if (query && !u.name.toLowerCase().includes(query)) return false;
    return true;
  });

  // Sort
  units.sort((a, b) => {
    let va = a[ctlState.sortBy], vb = b[ctlState.sortBy];
    if (ctlState.sortBy === 'tier') {
      const o = {S:0,A:1,B:2,C:3,D:4};
      va = o[va]??9; vb = o[vb]??9;
    }
    return ctlState.sortDir === 'asc' ? va - vb : vb - va;
  });

  // Group by tier when default sort
  if (ctlState.sortBy === 'avgPlace' || ctlState.sortBy === 'tier') {
    const tierOrder = ['S','A','B','C','D'];
    const grouped = {};
    tierOrder.forEach(t => grouped[t] = []);
    units.forEach(u => { if (!grouped[u.tier]) grouped[u.tier]=[]; grouped[u.tier].push(u); });
    tierOrder.forEach(tier => {
      const rows = grouped[tier];
      if (!rows || rows.length === 0) return;
      ctlTbody.appendChild(ctlRenderTierHeader(tier));
      rows.forEach(u => ctlTbody.appendChild(ctlRenderRow(u)));
    });
  } else {
    units.forEach(u => ctlTbody.appendChild(ctlRenderRow(u)));
  }
}

// ─── Sorting ──────────────────────────────────────────────────────────────────
function ctlSetSort(col, defaultDir) {
  if (ctlState.sortBy === col) {
    ctlState.sortDir = ctlState.sortDir === 'asc' ? 'desc' : 'asc';
  } else {
    ctlState.sortBy = col;
    ctlState.sortDir = defaultDir;
  }
  ctlUpdateSortHeaders();
  ctlRenderTable();
}

document.getElementById('ctlth-tier')?.addEventListener('click', () => ctlSetSort('tier', 'asc'));
document.getElementById('ctlth-avgplace')?.addEventListener('click', () => ctlSetSort('avgPlace', 'asc'));
document.getElementById('ctlth-winrate')?.addEventListener('click', () => ctlSetSort('winRate', 'desc'));
document.getElementById('ctlth-freq')?.addEventListener('click', () => ctlSetSort('frequency', 'desc'));

function ctlUpdateSortHeaders() {
  ['ctlth-tier','ctlth-avgplace','ctlth-winrate','ctlth-freq'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('ctl-active-sort');
    const arrow = el.querySelector('.ctl-sort-arrow');
    if (arrow) arrow.remove();
  });
  const map = { tier:'ctlth-tier', avgPlace:'ctlth-avgplace', winRate:'ctlth-winrate', frequency:'ctlth-freq' };
  const thId = map[ctlState.sortBy];
  if (thId) {
    const th = document.getElementById(thId);
    if (th) {
      th.classList.add('ctl-active-sort');
      const arrow = document.createElement('span');
      arrow.className = 'ctl-sort-arrow';
      arrow.textContent = ctlState.sortDir === 'asc' ? ' ▲' : ' ▼';
      th.appendChild(arrow);
    }
  }
}

// ─── Search ───────────────────────────────────────────────────────────────────
ctlSearchInput?.addEventListener('input', e => {
  ctlState.searchQuery = e.target.value.trim();
  ctlRenderTable();
});

// ─── Cost Filter Buttons ──────────────────────────────────────────────────────
document.querySelectorAll('.ctl-cost-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const cost = btn.dataset.ctlcost;
    if (cost === 'all') {
      // Toggle all on
      ctlState.activeCosts = new Set(['all']);
      document.querySelectorAll('.ctl-cost-btn').forEach(b => {
        b.classList.toggle('ctl-active', b.dataset.ctlcost === 'all');
      });
    } else {
      // Remove "all" selection, toggle individual cost
      ctlState.activeCosts.delete('all');
      document.getElementById('ctlcost-all').classList.remove('ctl-active');
      const numCost = parseInt(cost);
      if (ctlState.activeCosts.has(numCost)) {
        ctlState.activeCosts.delete(numCost);
        btn.classList.remove('ctl-active');
      } else {
        ctlState.activeCosts.add(numCost);
        btn.classList.add('ctl-active');
      }
      // If nothing selected → revert to All
      if (ctlState.activeCosts.size === 0) {
        ctlState.activeCosts.add('all');
        document.getElementById('ctlcost-all').classList.add('ctl-active');
      }
    }
    ctlRenderTable();
  });
});

// ─── Init Champion Tier List ──────────────────────────────────────────────────
function initChampionTierList() {
  ctlRenderTable();
  ctlUpdateSortHeaders();
}

// Mount everything
document.addEventListener('DOMContentLoaded', () => {
  initSquadBuilder();
  initChampionTierList();
});

