import fs from 'fs';

async function testParsing() {
  const response = await fetch('https://raw.communitydragon.org/latest/cdragon/tft/en_us.json');
  const parsed = await response.json();
  const activeSetKeys = Object.keys(parsed.sets).filter(k => k !== 'mutator');
  const realLatestSetKey = activeSetKeys.reduce((a, b) => parseInt(a) > parseInt(b) ? a : b);
  const traits = parsed.sets[realLatestSetKey].traits;
  
  function resolveVariables(template, variables) {
    if (!template) return '';
    return template.replace(/@([^@]+)@/g, (_, expr) => {
      const mulMatch = expr.match(/^([^*]+)\*([\d.]+)$/);
      if (mulMatch) {
        const [, varName, mul] = mulMatch;
        const val = variables[varName.trim()];
        if (val == null || isNaN(val)) return '';
        const result = parseFloat(val) * parseFloat(mul);
        return (Number.isInteger(result) ? result : Math.round(result * 10) / 10).toString();
      }
      const val = variables[expr.trim()];
      if (val == null || isNaN(val)) return '';
      return (Math.round(parseFloat(val) * 10) / 10).toString();
    });
  }

  function getMainDesc(rawDesc) {
    if (!rawDesc) return '';
    let s = rawDesc.replace(/<(row|expandRow)>[^<]*<\/(row|expandRow)>/gi, ' ');
    s = s.replace(/<[^>]+>/g, ' ');
    s = s.replace(/&nbsp;/g, ' ').replace(/&br;/gi, ' ');
    s = s.replace(/@([^@]+)@/g, '').replace(/%i:[^%]+%/g, '').replace(/\{[a-f0-9]+\}/gi, '');
    s = s.replace(/\([^)]+\)/g, '');
    return s.replace(/\s{2,}/g, ' ').replace(/^[,\s:]+|[,\s:]+$/g, '').trim();
  }

  let out = "";
  for (const t of traits.slice(0, 10)) {
    out += `\n\n=== ${t.name} ===\n`;
    out += `RAW:\n${t.desc}\n\n`;
    out += `MAIN DESC:\n${getMainDesc(t.desc)}\n`;
    
    out += `\nTHRESHOLDS:\n`;
    const threshRowTemplates = [];
    const rowRegex = /<row>([^<]*)<\/row>/gi;
    let m;
    while ((m = rowRegex.exec(t.desc)) !== null) {
      threshRowTemplates.push(m[1]);
    }
    
    (t.effects || []).forEach((eff, i) => {
      let rowTemplate = threshRowTemplates[i];
      if (!rowTemplate && t.desc) {
         const expandMatch = /<expandRow>([^<]*)<\/expandRow>/gi.exec(t.desc);
         if (expandMatch) rowTemplate = expandMatch[1];
      }
      if (rowTemplate && eff.variables) {
         const resolved = resolveVariables(rowTemplate, eff.variables)
          .replace(/<[^>]+>/g, ' ')
          .replace(/%i:[^%]+%/g, '')
          .replace(/@[^@]+@/g, '')
          .replace(/\([^)]+\)/g, '')
          .replace(/,\s*,/g, ',')
          .replace(/^[,\s:]+|[,\s:]+$/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
         out += `[Min ${eff.minUnits}]: ${resolved}\n`;
      }
    });
  }
  fs.writeFileSync('parse_output.txt', out);
}
testParsing();
