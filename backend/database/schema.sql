-- Twiggy Genie Normalized PostgreSQL Database Schema
-- Strict adherence to relational normalization, foreign keys, indexes, unique constraints, and numeric monetary types (INR).

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. User Profiles Table
CREATE TABLE IF NOT EXISTS user_profiles (
    profile_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    city VARCHAR(64) NOT NULL,
    diet VARCHAR(32) NOT NULL CHECK (diet IN ('veg', 'nonveg', 'jain', 'eggetarian')),
    budget NUMERIC(10, 2) DEFAULT 500.00,
    max_delivery_minutes INT DEFAULT 45,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_profiles_user_id ON user_profiles(user_id);

-- 3. User Addresses Table
CREATE TABLE IF NOT EXISTS user_addresses (
    address_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    address_line TEXT NOT NULL,
    city VARCHAR(64) NOT NULL,
    lat NUMERIC(9, 6),
    lng NUMERIC(9, 6),
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_addresses_user_id ON user_addresses(user_id);

-- 4. Restaurants Table
CREATE TABLE IF NOT EXISTS restaurants (
    restaurant_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    city VARCHAR(64) NOT NULL,
    cuisine VARCHAR(128) NOT NULL,
    rating NUMERIC(3, 2) DEFAULT 4.00,
    delivery_time_minutes INT DEFAULT 30,
    price_range VARCHAR(8) DEFAULT '$$',
    is_open BOOLEAN DEFAULT TRUE,
    lat NUMERIC(9, 6),
    lng NUMERIC(9, 6),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_restaurants_city ON restaurants(city);

-- 5. Dishes Table
CREATE TABLE IF NOT EXISTS dishes (
    dish_id VARCHAR(64) PRIMARY KEY,
    restaurant_id VARCHAR(64) NOT NULL REFERENCES restaurants(restaurant_id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    is_veg BOOLEAN NOT NULL DEFAULT FALSE,
    is_jain BOOLEAN NOT NULL DEFAULT FALSE,
    is_egg BOOLEAN NOT NULL DEFAULT FALSE,
    calories INT DEFAULT 0,
    spice_level VARCHAR(32) DEFAULT 'medium',
    prep_time_minutes INT DEFAULT 15,
    rating NUMERIC(3, 2) DEFAULT 4.00,
    is_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dishes_restaurant_id ON dishes(restaurant_id);

-- 6. Dish Allergens Table
CREATE TABLE IF NOT EXISTS dish_allergens (
    dish_id VARCHAR(64) NOT NULL REFERENCES dishes(dish_id) ON DELETE CASCADE,
    allergen_name VARCHAR(64) NOT NULL,
    PRIMARY KEY (dish_id, allergen_name)
);

-- 7. Carts Table
CREATE TABLE IF NOT EXISTS carts (
    cart_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(64) NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    restaurant_id VARCHAR(64) REFERENCES restaurants(restaurant_id) ON DELETE SET NULL,
    subtotal NUMERIC(10, 2) DEFAULT 0.00,
    delivery_fee NUMERIC(10, 2) DEFAULT 49.00,
    taxes NUMERIC(10, 2) DEFAULT 0.00,
    total NUMERIC(10, 2) DEFAULT 0.00,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Cart Items Table
CREATE TABLE IF NOT EXISTS cart_items (
    cart_item_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cart_id UUID NOT NULL REFERENCES carts(cart_id) ON DELETE CASCADE,
    dish_id VARCHAR(64) NOT NULL REFERENCES dishes(dish_id) ON DELETE CASCADE,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10, 2) NOT NULL,
    UNIQUE (cart_id, dish_id)
);

-- 9. Orders Table
CREATE TABLE IF NOT EXISTS orders (
    order_id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    restaurant_id VARCHAR(64) NOT NULL REFERENCES restaurants(restaurant_id) ON DELETE SET NULL,
    subtotal NUMERIC(10, 2) NOT NULL,
    delivery_fee NUMERIC(10, 2) NOT NULL,
    taxes NUMERIC(10, 2) NOT NULL,
    total NUMERIC(10, 2) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PLACED',
    estimated_delivery_minutes INT DEFAULT 30,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_orders_user_id ON orders(user_id);

-- 10. Order Items Table
CREATE TABLE IF NOT EXISTS order_items (
    order_item_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id VARCHAR(64) NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    dish_id VARCHAR(64) NOT NULL REFERENCES dishes(dish_id),
    name VARCHAR(128) NOT NULL,
    quantity INT NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL
);

-- 11. Order Status History Table
CREATE TABLE IF NOT EXISTS order_status_history (
    history_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id VARCHAR(64) NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL,
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 12. Order Confirmations Table
CREATE TABLE IF NOT EXISTS order_confirmations (
    confirmation_id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    cart_snapshot JSONB NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    is_used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 13. Conversations Table
CREATE TABLE IF NOT EXISTS conversations (
    conversation_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    title VARCHAR(255) DEFAULT 'New Conversation',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 14. Conversation Messages Table
CREATE TABLE IF NOT EXISTS conversation_messages (
    message_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(conversation_id) ON DELETE CASCADE,
    sender VARCHAR(32) NOT NULL CHECK (sender IN ('user', 'genie', 'system')),
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 15. Tool Execution Logs Table
CREATE TABLE IF NOT EXISTS tool_execution_logs (
    log_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(64) REFERENCES users(user_id) ON DELETE SET NULL,
    tool_name VARCHAR(128) NOT NULL,
    arguments JSONB,
    result JSONB,
    is_error BOOLEAN DEFAULT FALSE,
    execution_time_ms INT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 16. Evaluation Runs Table
CREATE TABLE IF NOT EXISTS evaluation_runs (
    run_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    total_intents INT NOT NULL,
    successful_tasks INT NOT NULL,
    success_percentage NUMERIC(5, 2) NOT NULL,
    total_execution_time_seconds NUMERIC(10, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 17. Evaluation Results Table
CREATE TABLE IF NOT EXISTS evaluation_results (
    result_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    run_id UUID NOT NULL REFERENCES evaluation_runs(run_id) ON DELETE CASCADE,
    intent_id VARCHAR(64) NOT NULL,
    pass_fail VARCHAR(8) NOT NULL CHECK (pass_fail IN ('PASS', 'FAIL')),
    failure_reason TEXT,
    tool_calls INT NOT NULL,
    execution_time_ms NUMERIC(8, 2) NOT NULL
);
