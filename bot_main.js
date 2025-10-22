// bot_main.js - Node.js Telegram Bot for Water Analytics
require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { spawn } = require('child_process');
const fs = require('fs');
const fsPromises = require('fs').promises;
const path = require('path');
const csv = require('csv-parser');
const { DateTime } = require('luxon');

// Bot configuration
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;

// Check if token is provided
if (!TOKEN) {
    console.error('❌ Error: TELEGRAM_BOT_TOKEN not found in environment variables');
    console.error('Please create a .env file with TELEGRAM_BOT_TOKEN=your_bot_token');
    process.exit(1);
}

const bot = new TelegramBot(TOKEN, { polling: true });

// Technician assignments
const TECHNICIANS = {
    "Руслан": [53, 240, 297, 236, 156, 243, 254, 202, 52, 178, 305, 212, 269, 114, 226, 87, 118, 108, 165, 280, 57, 282,
               242, 336, 184, 109, 335, 292, 54, 85, 232, 203, 60, 298, 281, 227, 208, 314, 279, 53, 296, 183, 302, 217,
               341, 244, 127, 50, 316, 265, 56, 174, 200, 155, 206, 104, 211, 249, 277, 58, 311, 163],
    "Дмитро": [190, 179, 116, 221, 18, 234, 209, 224, 175, 293, 197, 187, 213, 306, 294, 337, 287, 199, 229, 245, 343,
               182, 276, 321, 176, 256, 317, 278, 247, 189, 177, 210, 259, 275, 253, 260, 214, 323, 204, 301, 241, 121,
               228, 341, 302, 120, 340, 50, 265],
    "Ігор": [164, 327, 205, 126, 251, 154, 268, 51, 195, 55, 225, 180, 258, 172, 326, 239, 230, 233, 231, 193, 157, 286,
              186, 328, 198, 188, 61, 196, 59, 119, 238, 86, 218, 264, 192, 124, 113, 12, 122, 319, 112, 246, 185, 123,
              283, 322, 107]
};

/**
 * Check if we have fresh data for today
 * @returns {boolean} True if we have today's data
 */
async function hasFreshData() {
    try {
        // Check if analyzez.csv exists
        if (!(await fileExists('analyzez.csv'))) {
            return false;
        }

        // Get file modification time
        const stats = await fsPromises.stat('analyzez.csv');
        const fileDate = DateTime.fromJSDate(stats.mtime).toISODate();
        const today = DateTime.now().toISODate();

        return fileDate === today;
    } catch (error) {
        console.error('Error checking data freshness:', error);
        return false;
    }
}

/**
 * Get analysis data (either from cache or by running analysis)
 * @returns {Object} Analysis results
 */
async function getAnalysisData() {
    // Check if we have fresh data
    if (await hasFreshData()) {
        console.log('📊 Using cached data for today');
        return await readCsvFile('analyzez.csv');
    }

    console.log('🔄 Running fresh analysis...');
    // Run analysis to get fresh data
    await executeScript('api_dv.js');
    
    // Check if analysis was successful
    if (!(await fileExists('analyzez.csv'))) {
        throw new Error('Analysis failed - no data file created');
    }

    return await readCsvFile('analyzez.csv');
}

/**
 * Generate analysis report from data
 * @param {Array} df - Analysis data
 * @returns {string} Formatted report
 */
function generateAnalysisReport(df) {
    // Filter critical issues (dv3 неисправен)
    const critical = df.filter(row => 
        row.dv3 && row.dv3.includes('неисправен')
    );

    // Filter problem devices (dv1 неисправен or empty)
    const problem = df.filter(row => 
        (row.dv1 && row.dv1.includes('неисправен')) || 
        !row.dv1 || row.dv1.trim() === ''
    );

    // Build report
    const reportLines = ["<b>🔴 Критичні несправності:</b>"];
    
    if (critical.length === 0) {
        reportLines.push("— немає");
    } else {
        critical.forEach(row => {
            reportLines.push(`🔴 ${row.device_id} / ${row.address} (dv3 несправен)`);
        });
    }

    reportLines.push("\n<b>🟡 Проблемні датчики:</b>");
    
    if (problem.length === 0) {
        reportLines.push("— немає");
    } else {
        problem.forEach(row => {
            reportLines.push(`🟡 ${row.device_id} / ${row.address} (потребує уваги)`);
        });
    }

    // Calculate totals by technician
    const totals = [];
    for (const [name, ids] of Object.entries(TECHNICIANS)) {
        // Critical devices for this technician
        const crit = critical.filter(row => ids.includes(parseInt(row.device_id)));
        // Non-critical problem devices for this technician
        const noncrit = problem.filter(row => ids.includes(parseInt(row.device_id)));
        
        totals.push(`${name}: критичних ${crit.length}, потребує уваги ${noncrit.length}`);
    }

    reportLines.push("\n<b>📊 Підсумок по технікам:</b>");
    reportLines.push(...totals);

    return reportLines.join('\n');
}

/**
 * Read CSV file and return parsed data
 * @param {string} filePath - Path to CSV file
 * @returns {Array} Parsed CSV data
 */
async function readCsvFile(filePath) {
    return new Promise((resolve, reject) => {
        const results = [];
        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (data) => results.push(data))
            .on('end', () => resolve(results))
            .on('error', reject);
    });
}

/**
 * Check if file exists
 * @param {string} filePath - Path to file
 * @returns {boolean} True if file exists
 */
async function fileExists(filePath) {
    try {
        await fsPromises.access(filePath);
        return true;
    } catch {
        return false;
    }
}

/**
 * Execute Node.js script
 * @param {string} scriptPath - Path to script
 * @returns {Promise} Promise that resolves when script completes
 */
function executeScript(scriptPath) {
    return new Promise((resolve, reject) => {
        const child = spawn('node', [scriptPath], {
            stdio: 'inherit',
            shell: true
        });

        child.on('close', (code) => {
            if (code === 0) {
                resolve();
            } else {
                reject(new Error(`Script exited with code ${code}`));
            }
        });

        child.on('error', (error) => {
            reject(error);
        });
    });
}

/**
 * Start command handler
 */
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const keyboard = {
        reply_markup: {
            keyboard: [
                ["Аналіз Апаратів"]
            ],
            resize_keyboard: true
        }
    };
    
    const welcomeMessage = `🤖 <b>Водолій Аналітик</b>

Ласкаво просимо до системи моніторингу водяних автоматів!

<b>Функції бота:</b>
• Аналіз стану 149 водяних автоматів
• Моніторинг датчиків та сенсорів
• Звіти по технікам
• Автоматичне виявлення проблем

<b>Як використовувати:</b>
Натисніть кнопку "Аналіз Апаратів" для запуску повного аналізу системи.

⏱️ <i>Аналіз займає 1-2 хвилини</i>`;

    const inlineKeyboard = {
        reply_markup: {
            inline_keyboard: [
                [
                    {
                        text: "🚀 Запустити аналіз",
                        callback_data: "start_analysis"
                    }
                ]
            ]
        }
    };

    bot.sendMessage(chatId, welcomeMessage, { parse_mode: 'HTML', reply_markup: keyboard.reply_markup });
    bot.sendMessage(chatId, "Або натисніть кнопку нижче для швидкого запуску:", inlineKeyboard);
});

/**
 * Analytics command handler
 */
bot.onText(/\/analytics/, async (msg) => {
    const chatId = msg.chat.id;
    
    try {
        // Check if we have fresh data
        const hasData = await hasFreshData();
        
        if (hasData) {
            await bot.sendMessage(chatId, "📊 Використовую кешовані дані за сьогодні...");
        } else {
            await bot.sendMessage(chatId, "⏳ Запускаю аналіз, зачекайте 1–2 хвилини...");
        }

        // Get analysis data (either cached or fresh)
        const df = await getAnalysisData();

        // Generate and send report
        const report = generateAnalysisReport(df);
        await bot.sendMessage(chatId, report, { parse_mode: 'HTML' });

    } catch (error) {
        console.error('Error in analytics command:', error);
        if (error.message.includes('Script exited')) {
            await bot.sendMessage(chatId, "❌ Помилка при запуску api_dv.js.");
        } else {
            await bot.sendMessage(chatId, `⚠️ Помилка: ${error.message}`);
        }
    }
});

/**
 * Device analysis command handler
 */
bot.onText(/Аналіз Апаратів/, async (msg) => {
    const chatId = msg.chat.id;
    
    try {
        // Check if we have fresh data
        const hasData = await hasFreshData();
        
        if (hasData) {
            await bot.sendMessage(chatId, "📊 Використовую кешовані дані за сьогодні...");
        } else {
            await bot.sendMessage(chatId, "⏳ Запускаю аналіз, зачекайте 1–2 хвилини...");
        }

        // Get analysis data (either cached or fresh)
        const df = await getAnalysisData();

        // Generate and send report
        const report = generateAnalysisReport(df);
        await bot.sendMessage(chatId, report, { parse_mode: 'HTML' });

    } catch (error) {
        console.error('Error in device analysis:', error);
        if (error.message.includes('Script exited')) {
            await bot.sendMessage(chatId, "❌ Помилка при запуску api_dv.js.");
        } else {
            await bot.sendMessage(chatId, `⚠️ Помилка: ${error.message}`);
        }
    }
});

/**
 * Inline button callback handler
 */
bot.on('callback_query', async (callbackQuery) => {
    const chatId = callbackQuery.message.chat.id;
    const data = callbackQuery.data;

    if (data === 'start_analysis') {
        // Answer the callback query
        await bot.answerCallbackQuery(callbackQuery.id, { text: 'Запускаю аналіз...' });
        
        // Execute the same analysis function
        try {
            // Check if we have fresh data
            const hasData = await hasFreshData();
            
            if (hasData) {
                await bot.sendMessage(chatId, "📊 Використовую кешовані дані за сьогодні...");
            } else {
                await bot.sendMessage(chatId, "⏳ Запускаю аналіз, зачекайте 1–2 хвилини...");
            }

            // Get analysis data (either cached or fresh)
            const df = await getAnalysisData();

            // Generate and send report
            const report = generateAnalysisReport(df);
            await bot.sendMessage(chatId, report, { parse_mode: 'HTML' });

        } catch (error) {
            console.error('Error in callback analysis:', error);
            if (error.message.includes('Script exited')) {
                await bot.sendMessage(chatId, "❌ Помилка при запуску api_dv.js.");
            } else {
                await bot.sendMessage(chatId, `⚠️ Помилка: ${error.message}`);
            }
        }
    }
});


/**
 * Error handling
 */
bot.on('error', (error) => {
    console.error('Bot error:', error);
});

bot.on('polling_error', (error) => {
    console.error('Polling error:', error);
});

/**
 * Start the bot
 */
console.log('🤖 Бот запущено!');
console.log('Бот працює та очікує повідомлень...');

/**
 * Set up bot commands menu after bot is running
 */
bot.setMyCommands([
    { command: 'start', description: 'Повернутися на початок' },
    { command: 'analytics', description: 'Показати аналітику' }
]).then(() => {
    console.log('✅ Telegram menu commands set successfully');
}).catch((error) => {
    console.error('❌ Error setting menu commands:', error);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Зупиняю бота...');
    bot.stopPolling();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Зупиняю бота...');
    bot.stopPolling();
    process.exit(0);
});

module.exports = bot;
