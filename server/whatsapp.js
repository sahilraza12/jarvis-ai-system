import pkg from 'whatsapp-web.js';
const { Client, LocalAuth } = pkg;
import qrcode from 'qrcode-terminal';

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ]
  }
});

let isReady = false;
let isInitializing = false;
let hasDisplayedQr = false;

export function parsePhoneNumber(value) {
  if (!value || typeof value !== 'string') return null;

  const match = value.match(/(?:\+?\d[\d\s().-]{8,}\d)/);
  if (!match) return null;

  const digits = match[0].replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;

  return digits.startsWith('00') ? digits.slice(2) : digits;
}

export function extractMessageAfterNumber(value) {
  if (!value || typeof value !== 'string') return '';

  const match = value.match(/(?:\+?\d[\d\s().-]{8,}\d)/);
  if (!match) return value.trim();

  const index = value.indexOf(match[0]);
  const remainder = value.slice(index + match[0].length).trim();

  return remainder || 'Hello';
}

client.on('qr', (qr) => {
  if (hasDisplayedQr) {
    console.log('WhatsApp QR refreshed. Restart the server if the displayed QR expires.');
    return;
  }

  hasDisplayedQr = true;
  console.log("\n==================================================");
  console.log("⚡ Terminal mein is QR Code ko Mobile WhatsApp se scan karein:");
  console.log("==================================================");
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  console.log("\n✅ JARVIS WhatsApp Engine Ready & Connected!");
  isReady = true;
});

client.on('auth_failure', (msg) => {
  console.error('❌ WhatsApp Authentication Failed:', msg);
  isReady = false;
});

client.on('disconnected', (reason) => {
  console.warn('⚠️ WhatsApp Disconnected:', reason);
  isReady = false;
});

async function initializeWhatsApp(attempt = 1) {
  if (isInitializing || isReady) return;
  isInitializing = true;

  try {
    await client.initialize();
  } catch (err) {
    isReady = false;
    console.error(`⚠️ WhatsApp initialization attempt ${attempt} failed:`, err.message);

    if (/browser is already running|userDataDir/i.test(err.message)) {
      console.warn('⚠️ WhatsApp profile is already in use. Close the other WhatsApp server/browser instance before retrying.');
      return;
    }

    if (attempt < 3) {
      console.warn('⏳ Retrying WhatsApp initialization...');
      await new Promise(resolve => setTimeout(resolve, 3000));
      isInitializing = false;
      return initializeWhatsApp(attempt + 1);
    }

    console.warn('⚠️ WhatsApp disabled for this run. Server chat will still work.');
  } finally {
    isInitializing = false;
  }
}

// Non-blocking initialization
setTimeout(() => initializeWhatsApp(), 1000);

export async function sendWhatsAppMessage(personName, messageText) {
  if (!isReady) {
    console.error("❌ WhatsApp Client connect nahi hua hai. Terminal mein QR code check karein.");
    return false;
  }

  try {
    const cleanName = String(personName || '').trim();
    const directNumber = parsePhoneNumber(cleanName);

    if (directNumber) {
      const formattedNum = directNumber.length === 10 ? `91${directNumber}@c.us` : `${directNumber}@c.us`;
      await client.sendMessage(formattedNum, messageText);
      console.log(`✅ Message sent to direct number ${directNumber}: "${messageText}"`);
      return true;
    }

    const cleanSearchName = cleanName.toLowerCase().trim();
    if (!cleanSearchName) {
      console.error('❌ Empty WhatsApp target name or number.');
      return false;
    }

    console.log(`🔍 Searching WhatsApp for contact matching: "${cleanSearchName}"...`);

    const chats = await client.getChats();
    let targetChat = chats.find(chat => (chat.name || '').toLowerCase().includes(cleanSearchName));

    if (targetChat) {
      await client.sendMessage(targetChat.id._serialized, messageText);
      console.log(`✅ Message sent to "${targetChat.name}": "${messageText}"`);
      return true;
    }

    const contacts = await client.getContacts();
    let targetContact = contacts.find(c => {
      const name = (c.name || c.pushname || c.shortName || '').toLowerCase();
      return name.includes(cleanSearchName);
    });

    if (targetContact) {
      await client.sendMessage(targetContact.id._serialized, messageText);
      console.log(`✅ Message sent to "${targetContact.name || personName}": "${messageText}"`);
      return true;
    }

    console.error(`❌ Contact "${personName}" not found in WhatsApp.`);
    return false;

  } catch (err) {
    console.error("❌ WhatsApp Send Error:", err.message);
    return false;
  }
}