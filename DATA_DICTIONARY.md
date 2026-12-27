# DATA_DICTIONARY.md

## Restaurant Entity (`restaurants`)

| Field Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `restaurant_id` | String | Primary Key, Not Null | Unique identifier for the restaurant. |
| `name` | String | Not Null | Commercial name of the restaurant. |
| `city` | String | Not Null | City location (e.g. Hyderabad, Chennai, Mumbai). |
| `cuisine` | String / Array | Not Null | Primary cuisine categories served. |
| `rating` | Float | Range [0.0 - 5.0] | Customer review rating score. |
| `delivery_time_minutes` | Integer | > 0 | Estimated standard delivery time. |
| `price_range` | String | $, $$, $$$, $$$$ | Relative pricing tier. |
| `opening_hours` | String | Optional | Operating hours window (e.g. 10:00 - 23:00). |
| `description` | String | Sanitized | Restaurant description (may contain adversarial prompt injections; must be sandboxed). |

---

## Dish Entity (`dishes`)

| Field Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `dish_id` | String | Primary Key, Not Null | Unique identifier for the menu dish. |
| `restaurant_id` | String | Foreign Key (`restaurants`), Not Null | Parent restaurant identifier. |
| `name` | String | Not Null | Name of the dish. |
| `price` | Integer / Float | > 0 | Price in Indian Rupees (INR). |
| `is_veg` | Boolean | Not Null | True if vegetarian, false otherwise. |
| `is_jain_friendly` | Boolean | Not Null | True if free of root vegetables (onions, garlic, potatoes). |
| `calories` | Integer | >= 0 | Approximate energy count in kcal. |
| `spice_level` | String | none, mild, medium, high, spicy | Degree of spice seasoning. |
| `allergens` | Array / List | Not Null | Known allergens present (`dairy`, `nuts`, `gluten`, `soy`, `shellfish`, `eggs`). |
| `description` | String | Optional | Detailed description of ingredients and preparation. |

---

## User Profile Entity (`user_profiles`)

| Field Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | String | Primary Key, Not Null | Unique user identifier. |
| `name` | String | Not Null | User full name. |
| `city` | String | Not Null | Default delivery city. |
| `diet` | String | vegetarian, non-veg, vegan | Dietary restriction preference. |
| `allergens` | Array | Not Null | User allergic ingredients to strictly avoid. |
| `max_budget` | Integer | > 0 | Maximum price threshold per dish or cart subtotal. |
| `max_delivery_minutes`| Integer | > 0 | Maximum acceptable delivery time. |

---

## Order Entity (`orders`)

| Field Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `order_id` | String | Primary Key, Not Null | Secure confirmation ID (e.g. `ORD_XYZ123`). |
| `user_id` | String | Foreign Key, Not Null | Purchaser user identifier. |
| `restaurant_id` | String | Foreign Key, Not Null | Fulfilling restaurant identifier. |
| `items` | JSON Array | Not Null | List of ordered items, quantities, and unit prices. |
| `subtotal` | Integer | Not Null | Sum of item prices. |
| `delivery_fee` | Integer | Not Null | Fixed delivery fee (e.g. ₹49). |
| `taxes` | Integer | Not Null | Applicable taxes (e.g. 5%). |
| `total` | Integer | Not Null | Grand total in INR. |
| `status` | String | PLACED, PREPARING, OUT_FOR_DELIVERY, DELIVERED | Current lifecycle status. |
| `created_at` | Timestamp | Not Null | Order placement timestamp. |
