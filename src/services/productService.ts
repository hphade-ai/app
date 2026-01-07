import { shopify, session } from "../config/shopify";

interface Metafield {
  id: string;
  namespace: string;
  key: string;
  value: string;
  type: string;
}

interface Product {
  id: string;
  title: string;
  handle: string;
  metafields: {
    edges: Array<{
      node: Metafield;
    }>;
  };
}

export class ProductService {
  private client;

  constructor() {
    this.client = new shopify.clients.Graphql({ session });
  }

  // Query to fetch all products with metafields
  async getAllProductsWithMetafields(): Promise<Product[]> {
    const query = `
      query GetProducts($cursor: String) {
        products(first: 50, after: $cursor) {
          pageInfo {
            hasNextPage
            endCursor
          }
          edges {
            node {
              id
              title
              handle
              metafields(first: 50) {
                edges {
                  node {
                    id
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
    `;

    let allProducts: Product[] = [];
    let hasNextPage = true;
    let cursor: string | null = null;

    while (hasNextPage) {
      const response: any = await this.client.request(query, {
        variables: { cursor },
      });

      const products = response.data.products.edges.map(
        (edge: any) => edge.node
      );
      allProducts = [...allProducts, ...products];

      hasNextPage = response.data.products.pageInfo.hasNextPage;
      cursor = response.data.products.pageInfo.endCursor;

      console.log(`📦 Fetched ${allProducts.length} products so far...`);
    }

    return allProducts;
  }

  // Simplified update without publication logic
  async updateProductTitle(productId: string, newTitle: string): Promise<boolean> {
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
      const response: any = await this.client.request(updateMutation, {
        variables: {
          input: { id: productId, title: newTitle }
        },
      });

      // Handle both possible response formats
      const updateData =
        response?.productUpdate ||
        response?.data?.productUpdate ||
        null;

      if (!updateData) {
        console.error("❌ No productUpdate response received");
        return false;
      }

      // Check for user errors
      if (updateData.userErrors?.length > 0) {
        console.error("❌ Update errors:", updateData.userErrors);
        return false;
      }

      // Verify product was updated
      if (!updateData.product) {
        console.error("❌ No product returned in response");
        return false;
      }

      return true;

    } catch (error) {
      console.error("❌ Exception during update:", error);
      return false;
    }
  }

  // Bulk update product titles with rate limiting
  async bulkUpdateProductTitles(
    updates: Array<{ productId: string; newTitle: string }>
  ) {
    const results = [];

    for (const update of updates) {
      const success = await this.updateProductTitle(
        update.productId,
        update.newTitle
      );
      results.push({ ...update, success });

      // Add delay to avoid rate limiting
      await this.delay(500);
    }

    return results;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}