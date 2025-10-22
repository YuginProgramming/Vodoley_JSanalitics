// api_dv.js - Node.js version of the water analytics API
const axios = require('axios');
const fs = require('fs');
const fsPromises = require('fs').promises;
const path = require('path');
const csv = require('csv-parser');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const { DateTime } = require('luxon');

// Configuration
const CONFIG = {
    baseUrl: 'https://soliton.net.ua/water/api',
    timeout: 30000,
    retryAttempts: 3,
    retryDelay: 1000,
    requestDelay: 500
};

// HTTP client with retry logic
class HttpClient {
    constructor() {
        this.client = axios.create({
            timeout: CONFIG.timeout,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Accept': 'application/json, text/plain, */*',
                'Origin': 'https://soliton.net.ua'
            }
        });

        // Add retry interceptor
        this.client.interceptors.response.use(
            (response) => response,
            async (error) => {
                const config = error.config;
                if (!config || !config.__retryCount) {
                    config.__retryCount = 0;
                }

                if (config.__retryCount >= CONFIG.retryAttempts) {
                    return Promise.reject(error);
                }

                const retryStatusCodes = [429, 500, 502, 503, 504];
                if (retryStatusCodes.includes(error.response?.status)) {
                    config.__retryCount++;
                    await this.delay(CONFIG.retryDelay * config.__retryCount);
                    return this.client(config);
                }

                return Promise.reject(error);
            }
        );
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async post(url, data) {
        return await this.client.post(url, data);
    }
}

// Create HTTP client instance
const httpClient = new HttpClient();

/**
 * Get single device statistics
 * @param {number} deviceId - Device ID
 * @param {string} startDate - Start date
 * @param {string} endDate - End date
 * @returns {Object} Device stats result
 */
async function getSingleDeviceStats(deviceId, startDate, endDate) {
    const url = `${CONFIG.baseUrl}/water/index.php`;
    const data = { device_id: deviceId, ds: startDate, de: endDate };
    
    try {
        const response = await httpClient.post(url, data);
        if (response.status === 200) {
            return {
                device_id: deviceId,
                result: response.data,
                status: 'success'
            };
        }
    } catch (error) {
        console.error(`Ошибка при запросе продаж ${deviceId}:`, error.message);
    }
    
    return {
        device_id: deviceId,
        result: null,
        status: 'error'
    };
}

/**
 * Get device sensors data
 * @param {number} deviceId - Device ID
 * @returns {Object} Device sensors result
 */
async function getDeviceSensors(deviceId) {
    const url = `${CONFIG.baseUrl}/device_sensors.php`;
    const data = { device_id: deviceId };
    
    try {
        const response = await httpClient.post(url, data);
        if (response.status === 200) {
            return {
                device_id: deviceId,
                result: response.data,
                status: 'success'
            };
        }
    } catch (error) {
        console.error(`Ошибка при запросе сенсоров ${deviceId}:`, error.message);
    }
    
    return {
        device_id: deviceId,
        result: null,
        status: 'error'
    };
}

/**
 * Get all devices data
 * @param {Array} devicesList - List of device IDs
 * @param {string} startDate - Start date
 * @param {string} endDate - End date
 * @returns {Object} All devices data
 */
async function getAllDevicesData(devicesList, startDate, endDate) {
    console.log(`🚀 Сбор данных для ${devicesList.length} аппаратов...`);
    
    const results = { sales: {}, sensors: {} };
    
    for (const deviceId of devicesList) {
        // Get sales data
        const sales = await getSingleDeviceStats(deviceId, startDate, endDate);
        await httpClient.delay(CONFIG.requestDelay);
        
        // Get sensors data
        const sensors = await getDeviceSensors(deviceId);
        await httpClient.delay(CONFIG.requestDelay);
        
        results.sales[deviceId] = sales;
        results.sensors[deviceId] = sensors;
    }
    
    return results;
}

/**
 * Save CSV reports
 * @param {Object} allResults - All results data
 * @returns {Array} Created file names
 */
async function saveCsvReports(allResults) {
    const salesResults = allResults.sales;
    const sensorsResults = allResults.sensors;
    
    const salesData = [];
    const sensorsData = [];
    
    // Process sales data
    for (const [deviceId, sales] of Object.entries(salesResults)) {
        if (sales.status === 'success' && sales.result && sales.result.log) {
            for (const log of sales.result.log) {
                salesData.push({
                    device_id: deviceId,
                    date: log.date || '',
                    water_ordered: log.wz || '',
                    water_delivered: log.wg || '',
                    cash: log.mt || '',
                    card: log.mt_bn || '',
                    online: log.mt_www || ''
                });
            }
        }
    }
    
    // Process sensors data
    for (const [deviceId, sensors] of Object.entries(sensorsResults)) {
        if (sensors.status === 'success' && sensors.result && sensors.result.data) {
            const address = sensors.result.address || '';
            for (const sensor of sensors.result.data) {
                sensorsData.push({
                    device_id: deviceId,
                    address: address,
                    date: sensor.date || '',
                    sensor_name: sensor.name || '',
                    state: sensor.state || '',
                    sensor_value: sensor.sens_val || '',
                    description: sensor.descr || ''
                });
            }
        }
    }
    
    const createdFiles = [];
    
    // Save sales data
    if (salesData.length > 0) {
        const csvWriter = createCsvWriter({
            path: 'water_sales_detailed.csv',
            header: [
                { id: 'device_id', title: 'device_id' },
                { id: 'date', title: 'date' },
                { id: 'water_ordered', title: 'water_ordered' },
                { id: 'water_delivered', title: 'water_delivered' },
                { id: 'cash', title: 'cash' },
                { id: 'card', title: 'card' },
                { id: 'online', title: 'online' }
            ],
            encoding: 'utf8'
        });
        
        await csvWriter.writeRecords(salesData);
        createdFiles.push('water_sales_detailed.csv');
    }
    
    // Save sensors data
    if (sensorsData.length > 0) {
        const csvWriter = createCsvWriter({
            path: 'water_sensors_detailed.csv',
            header: [
                { id: 'device_id', title: 'device_id' },
                { id: 'address', title: 'address' },
                { id: 'date', title: 'date' },
                { id: 'sensor_name', title: 'sensor_name' },
                { id: 'state', title: 'state' },
                { id: 'sensor_value', title: 'sensor_value' },
                { id: 'description', title: 'description' }
            ],
            encoding: 'utf8'
        });
        
        await csvWriter.writeRecords(sensorsData);
        createdFiles.push('water_sensors_detailed.csv');
    }
    
    console.log('✅ Созданы water_sales_detailed.csv и water_sensors_detailed.csv');
    return createdFiles;
}

/**
 * Read CSV file
 * @param {string} filePath - Path to CSV file
 * @returns {Array} CSV data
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
 * Build DV table
 */
async function buildDvTable() {
    try {
        // Check if required files exist
        const sensorsFile = 'water_sensors_detailed.csv';
        const idFile = 'idname.csv';
        
        try {
            await fsPromises.access(sensorsFile);
            await fsPromises.access(idFile);
        } catch (error) {
            console.log('❌ Нет water_sensors_detailed.csv или idname.csv');
            return;
        }
        
        const dfId = await readCsvFile(idFile);
        const dfSensors = await readCsvFile(sensorsFile);
        
        const columns = ['device_id', 'address'];
        for (let i = 1; i <= 8; i++) {
            columns.push(`dv${i}`, `dtdv${i}`);
        }
        
        const result = [];
        
        for (const row of dfId) {
            const rid = parseInt(row.device_id);
            const addr = row.address;
            const rowData = { device_id: rid, address: addr };
            
            const dfDev = dfSensors.filter(sensor => parseInt(sensor.device_id) === rid);
            
            for (let i = 1; i <= 8; i++) {
                const sensorName = `dv${i}`;
                const match = dfDev.filter(sensor => sensor.sensor_name?.trim() === sensorName);
                
                if (match.length > 0) {
                    const sortedMatch = match.sort((a, b) => new Date(b.date) - new Date(a.date));
                    const last = sortedMatch[0];
                    rowData[`dv${i}`] = last.state || '';
                    rowData[`dtdv${i}`] = last.date || '';
                } else {
                    rowData[`dv${i}`] = '';
                    rowData[`dtdv${i}`] = '';
                }
            }
            
            result.push(rowData);
        }
        
        // Write DV table to CSV
        const csvWriter = createCsvWriter({
            path: 'dv.csv',
            header: columns.map(col => ({ id: col, title: col })),
            encoding: 'utf8'
        });
        
        await csvWriter.writeRecords(result);
        console.log('✅ dv.csv создано');
        
    } catch (error) {
        console.error('Ошибка при создании DV таблицы:', error);
    }
}

/**
 * Analyze DV table
 */
async function analyzeDvTable() {
    try {
        await fsPromises.access('dv.csv');
    } catch (error) {
        console.log('❌ dv.csv не найден');
        return;
    }
    
    const today = DateTime.now().toISODate();
    const yesterday = DateTime.now().minus({ days: 1 }).toISODate();
    
    const df = await readCsvFile('dv.csv');
    const result = [];
    
    function parseDate(value) {
        try {
            return DateTime.fromFormat(value.trim(), 'yyyy-MM-dd HH:mm:ss').toISODate();
        } catch {
            return null;
        }
    }
    
    for (const row of df) {
        const rid = parseInt(row.device_id);
        const addr = row.address;
        
        const dv1 = String(row.dv1 || '').trim().toLowerCase();
        const dtdv1 = parseDate(String(row.dtdv1 || ''));
        const dv3 = String(row.dv3 || '').trim().toLowerCase();
        const dtdv3 = parseDate(String(row.dtdv3 || ''));
        
        // === dv3 analysis ===
        let resultDv3;
        if (dv3 === 'on') {
            resultDv3 = 'исправен';
        } else {
            if (dtdv3 === today || dtdv3 === yesterday) {
                resultDv3 = 'исправен';
            } else {
                resultDv3 = 'неисправен';
            }
        }
        
        // === dv1 analysis ===
        let resultDv1;
        if (dv1 === 'off' && dv3 === 'on') {
            resultDv1 = 'исправен';
        } else if (dv1 === 'on' && dv3 === 'off') {
            resultDv1 = (dtdv1 === today || dtdv1 === yesterday) ? 'исправен' : 'неисправен';
        } else if (dv1 === 'on' && dv3 === 'on') {
            resultDv1 = (dtdv1 === today || dtdv1 === yesterday) ? 'исправен' : 'неисправен';
        } else {
            resultDv1 = '';
        }
        
        result.push({
            device_id: rid,
            address: addr,
            dv1: resultDv1,
            dv3: resultDv3
        });
    }
    
    // Write analysis results
    const csvWriter = createCsvWriter({
        path: 'analyzez.csv',
        header: [
            { id: 'device_id', title: 'device_id' },
            { id: 'address', title: 'address' },
            { id: 'dv1', title: 'dv1' },
            { id: 'dv3', title: 'dv3' }
        ],
        encoding: 'utf8'
    });
    
    await csvWriter.writeRecords(result);
    console.log('✅ analyzez.csv создано по обновлённой логике');
}

/**
 * Main function
 */
async function main() {
    try {
        // Check if idname.csv exists
        try {
            await fsPromises.access('idname.csv');
        } catch (error) {
            console.log('❌ Файл idname.csv не найден. Поместите его рядом со скриптом.');
            return;
        }
        
        const dfIds = await readCsvFile('idname.csv');
        const devices = dfIds
            .map(row => parseInt(row.device_id))
            .filter(id => !isNaN(id));
        
        const startDate = '2025-10-07 00:00:00';
        const endDate = '2025-10-12 23:59:59';
        
        console.log(`📋 Всего аппаратов для обработки: ${devices.length}`);
        
        const allResults = await getAllDevicesData(devices, startDate, endDate);
        await saveCsvReports(allResults);
        await buildDvTable();
        await analyzeDvTable();
        
        console.log('✅ Анализ завершен успешно');
        
    } catch (error) {
        console.error('Ошибка в main функции:', error);
    }
}

// Export functions for use in other modules
module.exports = {
    getSingleDeviceStats,
    getDeviceSensors,
    getAllDevicesData,
    saveCsvReports,
    buildDvTable,
    analyzeDvTable,
    main
};

// Run main function if this file is executed directly
if (require.main === module) {
    main();
}
