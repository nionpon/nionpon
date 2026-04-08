const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');

const url = 'https://metatft.com/';

async function fetchMetaData() {
    try {
        const { data } = await axios.get(url);
        const $ = cheerio.load(data);

        // For champions
        const champions = [];
        $('.champion-card').each((i, element) => {
            const name = $(element).find('.champion-name').text();
            const winrate = $(element).find('.winrate').text();
            const pickrate = $(element).find('.pickrate').text();
            const averagePlacement = $(element).find('.average-placement').text();
            champions.push({ name, winrate, pickrate, averagePlacement });
        });
        fs.writeFileSync('src/data/champions.json', JSON.stringify(champions, null, 2));

        // For items
        const items = [];
        $('.item-card').each((i, element) => {
            const itemName = $(element).find('.item-name').text();
            items.push({ itemName });
        });
        fs.writeFileSync('src/data/items.json', JSON.stringify(items, null, 2));

        // For traits
        const traits = [];
        $('.trait-card').each((i, element) => {
            const traitName = $(element).find('.trait-name').text();
            traits.push({ traitName });
        });
        fs.writeFileSync('src/data/traits.json', JSON.stringify(traits, null, 2));

        // For comps
        const comps = [];
        $('.comp-card').each((i, element) => {
            const compName = $(element).find('.comp-name').text();
            comps.push({ compName });
        });
        fs.writeFileSync('src/data/comps.json', JSON.stringify(comps, null, 2));

        console.log('Data fetching completed successfully!');
    } catch (error) {
        console.error('Error fetching data:', error);
    }
}

fetchMetaData();