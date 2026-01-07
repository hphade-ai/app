// src/index.ts
import express from "express";
import crypto from "crypto";
import dotenv from "dotenv";
import axios from "axios";
dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;
const SHOPIFY_WEBHOOK_SECRET = process.env.SHOPIFY_WEBHOOK_SECRET;
const SHOPIFY_ADMIN_API_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN;
const SHOPIFY_STORE_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
// ---------------------------
// RAW BODY FOR HMAC CHECK
// ---------------------------
app.use(express.json({
    verify: (req, res, buf) => {
        req.rawBody = buf.toString();
    },
}));
// ---------------------------
// VERIFY WEBHOOK SIGNATURE
// ---------------------------
function verifyShopifyWebhook(req) {
    const hmac = req.get("X-Shopify-Hmac-Sha256");
    if (!hmac)
        return false;
    const hash = crypto
        .createHmac("sha256", SHOPIFY_WEBHOOK_SECRET)
        .update(req.rawBody)
        .digest("base64");
    return hash === hmac;
}
// ---------------------------
// GRAPHQL CLIENT
// ---------------------------
async function shopifyGraphQL(query, variables) {
    const response = await axios.post(`https://${SHOPIFY_STORE_DOMAIN}/admin/api/2024-01/graphql.json`, { query, variables }, {
        headers: {
            "X-Shopify-Access-Token": SHOPIFY_ADMIN_API_TOKEN,
            "Content-Type": "application/json",
        },
    });
    return response.data.data;
}
// ---------------------------
// FETCH PRODUCT + METAFIELDS
// ---------------------------
async function fetchProductMetafields(productId) {
    const query = `
    query ProductWithMetafields {
      product(id: "gid://shopify/Product/${productId}") {
        id
        title

        metafields(first: 100) {
          edges {
            node {
              namespace
              key
              value
              type
            }
          }
        }

        variants(first: 100) {
          edges {
            node {
              id
              title
              price

              metafields(first: 100) {
                edges {
                  node {
                    namespace
                    key
                    value
                    type
                  }
                }
              }
            }
          }
        }
      }
    }
  `;
    const result = await shopifyGraphQL(query);
    return result.product;
}
// ---------------------------
// UPDATE PRODUCT TITLE + PUBLISH
// ---------------------------
async function updateProductTitle(productId, newTitle) {
    const updateMutation = `
    mutation UpdateProductTitle($input: ProductInput!) {
      productUpdate(input: $input) {
        product {
          id
          title
        }
        userErrors {
          field
          message
        }
      }
    }
  `;
    try {
        const rawResp = await shopifyGraphQL(updateMutation, {
            input: { id: productId, title: newTitle },
        });
        const updateResp = rawResp?.productUpdate;
        if (!updateResp)
            return false;
        if (updateResp.userErrors?.length) {
            console.error("❌ Product update errors:", updateResp.userErrors);
            return false;
        }
        console.log("✅ Title updated:", updateResp.product.title);
        // ---------------------------
        // GET PUBLICATIONS
        // ---------------------------
        const pubQuery = `
      query GetPublications {
        publications(first: 20) {
          edges {
            node {
              id
              name
            }
          }
        }
      }
    `;
        const pubResp = await shopifyGraphQL(pubQuery);
        const pubs = pubResp?.publications?.edges;
        if (!pubs?.length) {
            console.error("❌ No publications found.");
            return false;
        }
        const publicationIds = pubs.map((e) => e.node.id);
        console.log("📢 Publish channels:", publicationIds);
        // ---------------------------
        // PUBLISH PRODUCT
        // ---------------------------
        const publishMutation = `
      mutation PublishProduct($id: ID!, $input: [PublicationInput!]!) {
        publishablePublish(id: $id, input: $input) {
          publishable {
            availablePublicationsCount {
              count
            }
          }
          userErrors {
            field
            message
          }
        }
      }
    `;
        const publishInput = publicationIds.map((pubId) => ({
            publicationId: pubId,
        }));
        const publishResp = await shopifyGraphQL(publishMutation, {
            id: productId,
            input: publishInput,
        });
        const publishData = publishResp?.publishablePublish;
        if (publishData?.userErrors?.length) {
            console.error("❌ Publish errors:", publishData.userErrors);
            return false;
        }
        console.log("✅ Product published to all channels!");
        return true;
    }
    catch (err) {
        console.error("❌ Exception:", err);
        return false;
    }
}
// ---------------------------
// AUTO-UPDATE TITLE FROM WEBHOOK
// ---------------------------
async function updateProductTitleFromWebhook(product) {
    const productId = `gid://shopify/Product/${product.id}`;
    const originalTitle = product.title;
    // get metafield: custom.model
    const modelMeta = product.metafields.find((m) => m.namespace === "custom" && m.key === "model");
    const modelValue = modelMeta?.value || "";
    // build new title
    const newTitle = modelValue
        ? `${originalTitle} ${modelValue}`
        : originalTitle;
    console.log("📝 New title:", newTitle);
    await updateProductTitle(productId, newTitle);
}
// ---------------------------
// PRODUCT CREATE WEBHOOK
// ---------------------------
app.post("/webhooks/products/create", async (req, res) => {
    try {
        if (!verifyShopifyWebhook(req)) {
            return res.status(401).send("Unauthorized");
        }
        const product = req.body;
        console.log("📦 Product created:", product.id);
        // STEP 1 → Fetch metafields via GraphQL
        const gqlProduct = await fetchProductMetafields(product.id);
        // STEP 2 → Merge metafields into webhook product object
        product.metafields = gqlProduct.metafields.edges.map((m) => m.node);
        // STEP 3 → Update title based on metafield
        await updateProductTitleFromWebhook(product);
        res.status(200).send("OK");
    }
    catch (err) {
        console.error("❌ Webhook error:", err);
        res.status(500).send("Error");
    }
});
// ---------------------------
app.get("/health", (req, res) => res.send("OK"));
// ---------------------------
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
});
