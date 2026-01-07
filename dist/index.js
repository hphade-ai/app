import { ProductService } from "./services/productService";
async function main() {
    const startTime = Date.now();
    const productService = new ProductService();
    const result = {
        success: 0,
        failed: 0,
        skipped: 0,
        errors: []
    };
    try {
        console.log("🚀 Starting bulk product title update...\n");
        console.log("📦 Fetching all products with metafields...");
        const products = await productService.getAllProductsWithMetafields();
        console.log(`\n✅ Found ${products.length} products`);
        console.log("=".repeat(60));
        if (products.length === 0) {
            console.log("No products to update");
            return;
        }
        // Process products in batches
        const BATCH_SIZE = 10;
        const DELAY_BETWEEN_BATCHES = 1000; // 1 second
        const DELAY_BETWEEN_UPDATES = 300; // 300ms between individual updates
        for (let i = 0; i < products.length; i += BATCH_SIZE) {
            const batch = products.slice(i, i + BATCH_SIZE);
            const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
            const totalBatches = Math.ceil(products.length / BATCH_SIZE);
            console.log(`\n📊 Processing Batch ${batchNumber}/${totalBatches}`);
            console.log("─".repeat(60));
            for (const product of batch) {
                try {
                    // Extract model metafield
                    const modelMetafield = product.metafields.edges.find(({ node }) => node.namespace === "custom" && node.key === "model");
                    const modelValue = modelMetafield?.node.value || null;
                    // Skip if no model metafield
                    if (!modelValue) {
                        console.log(`⏭️  Skipping: ${product.title} - No model metafield`);
                        result.skipped++;
                        continue;
                    }
                    // Check if model is already in the title
                    if (product.title.includes(modelValue)) {
                        console.log(`⏭️  Skipping: ${product.title} - Already has model`);
                        result.skipped++;
                        continue;
                    }
                    // Generate new title
                    const newTitle = `${product.title} ${modelValue}`;
                    console.log(`🔄 Updating: ${product.title}`);
                    console.log(`   New title: ${newTitle}`);
                    // Update the product
                    const success = await productService.updateProductTitle(product.id, newTitle);
                    if (success) {
                        result.success++;
                        console.log(`   ✅ Success`);
                    }
                    else {
                        result.failed++;
                        result.errors.push({
                            productId: product.id,
                            title: product.title,
                            error: "Update returned false"
                        });
                        console.log(`   ❌ Failed`);
                    }
                    // Delay between updates
                    await delay(DELAY_BETWEEN_UPDATES);
                }
                catch (error) {
                    result.failed++;
                    const errorMessage = error instanceof Error ? error.message : String(error);
                    result.errors.push({
                        productId: product.id,
                        title: product.title,
                        error: errorMessage
                    });
                    console.error(`   ❌ Error: ${errorMessage}`);
                }
            }
            // Delay between batches (except for last batch)
            if (i + BATCH_SIZE < products.length) {
                console.log(`\n⏳ Waiting ${DELAY_BETWEEN_BATCHES}ms before next batch...`);
                await delay(DELAY_BETWEEN_BATCHES);
            }
        }
        // Final summary
        const duration = ((Date.now() - startTime) / 1000).toFixed(2);
        console.log("\n" + "=".repeat(60));
        console.log("📋 FINAL SUMMARY");
        console.log("=".repeat(60));
        console.log(`✅ Successfully updated: ${result.success}`);
        console.log(`⏭️  Skipped (no model/already updated): ${result.skipped}`);
        console.log(`❌ Failed: ${result.failed}`);
        console.log(`⏱️  Total duration: ${duration}s`);
        console.log(`📦 Total products processed: ${products.length}`);
        if (result.errors.length > 0) {
            console.log("\n❌ Failed Products:");
            console.log("─".repeat(60));
            result.errors.forEach(({ productId, title, error }) => {
                console.log(`  Product: ${title}`);
                console.log(`  ID: ${productId}`);
                console.log(`  Error: ${error}`);
                console.log("");
            });
        }
        console.log("\n✅ Bulk update complete!");
    }
    catch (error) {
        console.error("\n❌ Fatal error during bulk update:", error);
        process.exit(1);
    }
}
function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
main();
