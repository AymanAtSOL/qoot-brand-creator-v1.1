const fs = require('node:fs');
const path = require('node:path');

loadEnv(path.join(__dirname, '.env'));

const config = {
  baseUrl: process.env.QOOT_BASE_URL,
  token: process.env.QOOT_ADMIN_TOKEN,
  endpoint: '/api/v3/admin/brands',
  inputFile: process.argv[2] || './brands.prod.csv',
  dryRun: process.env.DRY_RUN !== 'false',
  delayMs: Number(process.env.DELAY_MS || 300),
};

async function main() {
  if (!config.baseUrl) throw new Error('QOOT_BASE_URL is missing from .env');
  if (!config.token) throw new Error('QOOT_ADMIN_TOKEN is missing from .env');
  if (!Number.isFinite(config.delayMs) || config.delayMs < 0) {
    throw new Error('DELAY_MS must be zero or a positive number.');
  }

  const inputPath = path.resolve(process.cwd(), config.inputFile);
  const brands = loadBrands(inputPath);

  console.log(`Input: ${inputPath}`);
  console.log(`Brands: ${brands.length}`);
  console.log(`Mode: ${config.dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Endpoint: ${config.baseUrl}${config.endpoint}\n`);

  let created = 0;
  let dryRun = 0;
  let failed = 0;

  for (let i = 0; i < brands.length; i += 1) {
    const brand = brands[i];

    try {
      const body = {
        arabicName: requiredText(brand.arabicName, 'arabicName', i),
        englishName: requiredText(brand.englishName, 'englishName', i),
        priority: 4,
        showInHome: null,
        isEnabled: false,
        doNotIncludeInItemName: parseBoolean(
          brand.doNotIncludeInItemName,
          'doNotIncludeInItemName',
          i,
          false
        ),
      };

      const prefix = `[${i + 1}/${brands.length}] ${body.englishName}`;

      if (config.dryRun) {
        dryRun += 1;
        console.log(`${prefix}:`, JSON.stringify(body));
      } else {
        const response = await fetch(`${config.baseUrl}${config.endpoint}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });

        const responseText = await response.text();

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${responseText}`);
        }

        created += 1;
        console.log(`${prefix}: created`);
      }
    } catch (error) {
      failed += 1;
      console.error(`[${i + 1}/${brands.length}]: FAILED - ${error.message}`);
    }

    if (i < brands.length - 1 && config.delayMs > 0) {
      await sleep(config.delayMs);
    }
  }

  console.log(`\nFinished. Created: ${created}, Dry run: ${dryRun}, Failed: ${failed}`);
}

function loadBrands(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }

  const extension = path.extname(filePath).toLowerCase();
  const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');

  if (extension === '.json') {
    const brands = JSON.parse(text);

    if (!Array.isArray(brands)) {
      throw new Error('JSON input must contain an array.');
    }

    return brands;
  }

  if (extension === '.csv') {
    return parseBrandCsv(text);
  }

  throw new Error('Input file must be .csv or .json.');
}

function parseBrandCsv(text) {
  const rows = parseCsvRows(text).filter((row) =>
    row.some((cell) => String(cell).trim() !== '')
  );

  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one brand.');
  }

  const headers = rows[0].map(normalizeHeader);
  const arabicNameIndex = headers.indexOf('arabicname');
  const englishNameIndex = headers.indexOf('englishname');
  const doNotIncludeIndex = headers.indexOf('donotincludeinitemname');

  if (arabicNameIndex === -1 || englishNameIndex === -1) {
    throw new Error('CSV headers must include arabicName and englishName.');
  }

  return rows.slice(1).map((row) => ({
    arabicName: row[arabicNameIndex] ?? '',
    englishName: row[englishNameIndex] ?? '',
    doNotIncludeInItemName:
      doNotIncludeIndex === -1 ? undefined : row[doNotIncludeIndex],
  }));
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let value = '';
  let insideQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const character = text[i];

    if (character === '"') {
      if (insideQuotes && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
      continue;
    }

    if (character === ',' && !insideQuotes) {
      row.push(value);
      value = '';
      continue;
    }

    if ((character === '\n' || character === '\r') && !insideQuotes) {
      if (character === '\r' && text[i + 1] === '\n') {
        i += 1;
      }

      row.push(value);
      rows.push(row);
      row = [];
      value = '';
      continue;
    }

    value += character;
  }

  if (value !== '' || row.length > 0) {
    row.push(value);
    rows.push(row);
  }

  if (insideQuotes) {
    throw new Error('CSV contains an unclosed quoted value.');
  }

  return rows;
}

function normalizeHeader(value) {
  return String(value).trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function requiredText(value, field, index) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Row ${index + 1}: ${field} is required.`);
  }

  return value.trim();
}

function parseBoolean(value, field, index, defaultValue) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultValue;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  const normalized = String(value).trim().toLowerCase();

  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n'].includes(normalized)) return false;

  throw new Error(
    `Row ${index + 1}: ${field} must be true/false, yes/no, or 1/0.`
  );
}

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error(`Stopped: ${error.message}`);
  process.exitCode = 1;
});
