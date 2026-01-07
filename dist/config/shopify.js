import { shopifyApi, ApiVersion } from '@shopify/shopify-api';
import '@shopify/shopify-api/adapters/node';
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
if (!process.env.SHOPIFY_STORE_DOMAIN || !process.env.SHOPIFY_API_KEY ||
    !process.env.SHOPIFY_API_SECRET || !process.env.SHOPIFY_ACCESS_TOKEN) {
    process.exit(1);
}
const cleanShopDomain = (domain) => {
    return domain
        .replace('https://', '')
        .replace('http://', '')
        .replace('www.', '')
        .replace(/\/$/, '')
        .trim();
};
const shopDomain = cleanShopDomain(process.env.SHOPIFY_STORE_DOMAIN);
console.log('\nCleaned shop domain:', shopDomain);
if (!shopDomain.includes('myshopify.com')) {
    console.error('\n❌ Error: SHOPIFY_STORE_DOMAIN must be a myshopify.com domain');
    console.error('Example: your-store.myshopify.com');
    console.error('You provided:', shopDomain);
    process.exit(1);
}
export const shopify = shopifyApi({
    apiKey: process.env.SHOPIFY_API_KEY,
    apiSecretKey: process.env.SHOPIFY_API_SECRET,
    scopes: ['read_products', 'write_products'],
    hostName: shopDomain,
    apiVersion: ApiVersion.July23,
    isEmbeddedApp: false,
    isCustomStoreApp: true,
    adminApiAccessToken: process.env.SHOPIFY_ACCESS_TOKEN,
});
export const session = shopify.session.customAppSession(shopDomain);
session.accessToken = process.env.SHOPIFY_ACCESS_TOKEN;
