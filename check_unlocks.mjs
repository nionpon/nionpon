const res = await fetch('https://raw.communitydragon.org/latest/cdragon/tft/en_us.json');
const data = await res.json();
const keys = Object.keys(data.sets).filter(k => k !== 'mutator');
const latest = keys.reduce((a,b) => parseInt(a)>parseInt(b)?a:b);
const champs = data.sets[latest].champions;
const traits = data.sets[latest].traits;

// All cost-7 champs
console.log('=== COST 7 CHAMPS ===');
champs.filter(c => c.cost === 7 && c.apiName && c.apiName.startsWith('TFT16_')).forEach(c => {
  console.log(c.name.trim(), '| traits:', (c.traits||[]).join(', '));
});

// Unique traits (1-unit threshold)
console.log('\n=== UNIQUE TRAIT DESCRIPTIONS ===');
const checkTraits = ['Ascendant','Caretaker','Chainbreaker','Riftscourge','Rune Mage','Heroic','Immortal','Ixtal'];
checkTraits.forEach(tName => {
  const t = traits.find(t => t.name === tName);
  if (!t) return;
  let desc = (t.desc||'')
    .replace(/<ShowIfCustom[^>]*>[\s\S]*?<\/ShowIfCustom[^>]*>/gi,'')
    .replace(/<ShowIf[^>]*>/gi,'').replace(/<\/ShowIf[^>]*>/gi,'')
    .replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ')
    .replace(/@[^@]+@/g,'').replace(/%i:[^%]+%/g,'')
    .replace(/\s{2,}/g,' ').trim().substring(0,250);
  console.log(`\n${tName}:\n${desc}`);
});

// Shurima champions
console.log('\n=== SHURIMA MEMBERS ===');
champs.filter(c => (c.traits||[]).includes('Shurima') && c.apiName?.startsWith('TFT16_')).forEach(c => {
  console.log(c.name.trim(), c.cost);
});
