import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'twiggy_genie_super_secret_key_2026';

const users = {};
const carts = {};
const orders = {};

users['user_vip'] = {
  userId: 'user_vip',
  email: 'aarav@twiggy.test',
  profile: {
    userId: 'user_vip',
    name: 'Aarav Sharma',
    city: 'Hyderabad',
    address: 'Hitech City, Hyderabad',
    lat: 17.4483,
    lng: 78.3915,
    diet: 'veg',
    allergens: ['peanuts', 'shellfish'],
    budget: 500,
    maxDeliveryMinutes: 30
  }
};

const restaurants = [
  {
    id: 'rest_1',
    name: 'Bawarchi Biryani House',
    city: 'Hyderabad',
    cuisine: 'Hyderabadi, Biryani, Mughlai',
    rating: 4.5,
    deliveryTimeMinutes: 30,
    priceRange: '$$',
    isOpen: true,
    lat: 17.4000,
    lng: 78.4800,
    menu: [
      { id: 'item_1', name: 'Special Chicken Dum Biryani', price: 349, isVeg: false, isJain: false, isEgg: false, calories: 750, allergens: ['dairy', 'nuts'], spiceLevel: 'high', prepTimeMinutes: 15, rating: 4.6, isAvailable: true, description: 'Aromatic basmati rice cooked with tender chicken and authentic spices' },
      { id: 'item_2', name: 'Paneer 65 Biryani', price: 279, isVeg: true, isJain: false, isEgg: false, calories: 550, allergens: ['dairy'], spiceLevel: 'spicy', prepTimeMinutes: 12, rating: 4.4, isAvailable: true, description: 'Spicy and tangy paneer chunks layered with flavorful basmati rice' },
      { id: 'item_3', name: 'Jain Vegetable Pulao', price: 220, isVeg: true, isJain: true, isEgg: false, calories: 410, allergens: ['dairy'], spiceLevel: 'mild', prepTimeMinutes: 10, rating: 4.3, isAvailable: true, description: 'Root-vegetable free aromatic rice cooked with green peas and mild spices' }
    ]
  },
  {
    id: 'rest_2',
    name: 'Saravana Bhavan',
    city: 'Chennai',
    cuisine: 'South Indian, Dosa, Tiffin',
    rating: 4.6,
    deliveryTimeMinutes: 25,
    priceRange: '$',
    isOpen: true,
    lat: 13.0827,
    lng: 80.2707,
    menu: [
      { id: 'item_4', name: 'Ghee Roast Masala Dosa', price: 180, isVeg: true, isJain: false, isEgg: false, calories: 450, allergens: ['dairy'], spiceLevel: 'medium', prepTimeMinutes: 10, rating: 4.7, isAvailable: true, description: 'Crispy fermented crepe roasted in pure ghee stuffed with spiced potato' },
      { id: 'item_5', name: 'Egg Dosa', price: 190, isVeg: false, isJain: false, isEgg: true, calories: 490, allergens: ['egg', 'dairy'], spiceLevel: 'medium', prepTimeMinutes: 10, rating: 4.5, isAvailable: true, description: 'Crispy dosa layered with farm-fresh beaten egg' },
      { id: 'item_6', name: 'Filter Coffee', price: 60, isVeg: true, isJain: true, isEgg: false, calories: 120, allergens: ['dairy'], spiceLevel: 'none', prepTimeMinutes: 5, rating: 4.8, isAvailable: true, description: 'Traditional South Indian brewed coffee with frothy milk' }
    ]
  },
  {
    id: 'rest_3',
    name: 'Mumbai Spice & Pav',
    city: 'Mumbai',
    cuisine: 'Street Food, Chaat, Fast Food',
    rating: 4.4,
    deliveryTimeMinutes: 20,
    priceRange: '$',
    isOpen: true,
    lat: 18.9220,
    lng: 72.8347,
    menu: [
      { id: 'item_7', name: 'Jain Pav Bhaji', price: 150, isVeg: true, isJain: true, isEgg: false, calories: 380, allergens: ['dairy'], spiceLevel: 'medium', prepTimeMinutes: 8, rating: 4.5, isAvailable: true, description: 'Buttery mashed vegetable curry prepared without root vegetables served with soft buttered pav' },
      { id: 'item_8', name: 'Cheese Vada Pav', price: 90, isVeg: true, isJain: false, isEgg: false, calories: 320, allergens: ['dairy', 'gluten'], spiceLevel: 'spicy', prepTimeMinutes: 5, rating: 4.3, isAvailable: true, description: 'Spiced potato fritter in a bun loaded with melting cheese' }
    ]
  },
  {
    id: 'rest_4',
    name: 'Bangalore Brew & Bites',
    city: 'Bangalore',
    cuisine: 'Cafe, Continental, South Indian',
    rating: 4.7,
    deliveryTimeMinutes: 35,
    priceRange: '$$',
    isOpen: true,
    lat: 12.9716,
    lng: 77.5946,
    menu: [
      { id: 'item_9', name: 'Bisi Bele Bath', price: 190, isVeg: true, isJain: false, isEgg: false, calories: 420, allergens: ['dairy', 'nuts'], spiceLevel: 'medium', prepTimeMinutes: 12, rating: 4.6, isAvailable: true, description: 'Traditional spicy lentil rice dish cooked with vegetables and ghee' },
      { id: 'item_10', name: 'Cold Brew Coffee', price: 160, isVeg: true, isJain: true, isEgg: false, calories: 90, allergens: [], spiceLevel: 'none', prepTimeMinutes: 3, rating: 4.8, isAvailable: true, description: 'Smooth, slow-steeped cold coffee served over ice' }
    ]
  }
];

const authenticateUser = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const userIdHeader = req.headers['x-user-id'];

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.userId = decoded.userId;
      return next();
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  if (userIdHeader) {
    req.userId = userIdHeader;
    return next();
  }

  req.userId = 'default_user';
  next();
};

function calculateETA(restaurant, userLat, userLng) {
  const prepTime = Math.max(...restaurant.menu.map(i => i.prepTimeMinutes || 15));
  if (!restaurant.lat || !restaurant.lng || !userLat || !userLng) {
    return restaurant.deliveryTimeMinutes || (prepTime + 15);
  }
  const R = 6371;
  const dLat = (userLat - restaurant.lat) * Math.PI / 180;
  const dLng = (userLng - restaurant.lng) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(restaurant.lat * Math.PI / 180) * Math.cos(userLat * Math.PI / 180) *
            Math.sin(dLng/2) * Math.sin(dLng/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distanceKm = R * c;
  const travelTimeMinutes = Math.round(distanceKm * 3);
  return prepTime + travelTimeMinutes;
}

app.get('/api/restaurants', authenticateUser, (req, res) => {
  const { city, query, cuisine, minRating, maxPrice, maxDeliveryTime, diet, allergen } = req.query;
  const user = users[req.userId];
  const userProfile = user ? user.profile : { diet: 'veg', allergens: [], budget: 1000, city: 'Hyderabad' };

  const targetCity = city || userProfile.city || 'Hyderabad';
  const targetDiet = diet || userProfile.diet;
  const targetBudget = maxPrice ? Number(maxPrice) : userProfile.budget;
  const targetAllergens = allergen ? allergen.split(',') : (userProfile.allergens || []);

  let results = [...restaurants].filter(r => targetCity.toLowerCase() === 'all' || r.city.toLowerCase() === targetCity.toLowerCase());

  if (cuisine) {
    results = results.filter(r => r.cuisine.toLowerCase().includes(cuisine.toLowerCase()));
  }
  if (minRating) {
    results = results.filter(r => r.rating >= Number(minRating));
  }

  const enrichedRestaurants = results.map(rest => {
    const eta = calculateETA(rest, userProfile.lat, userProfile.lng);
    let menu = [...rest.menu];

    if (targetDiet === 'veg') {
      menu = menu.filter(item => item.isVeg === true);
    } else if (targetDiet === 'jain') {
      menu = menu.filter(item => item.isJain === true);
    } else if (targetDiet === 'eggetarian') {
      menu = menu.filter(item => item.isVeg === true || item.isEgg === true || item.allergens.includes('egg'));
    }

    if (targetBudget) {
      menu = menu.filter(item => item.price <= targetBudget);
    }

    if (targetAllergens.length > 0) {
      menu = menu.filter(item => !item.allergens.some(a => targetAllergens.includes(a)));
    }

    if (query) {
      const q = query.toLowerCase();
      menu = menu.filter(item => item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q));
    }

    return {
      ...rest,
      calculatedETA: eta,
      menu
    };
  }).filter(rest => rest.menu.length > 0 && rest.isOpen);

  res.json({ restaurants: enrichedRestaurants });
});

app.get('/api/restaurants/:id', authenticateUser, (req, res) => {
  const rest = restaurants.find(r => r.id === req.params.id);
  if (!rest) return res.status(404).json({ error: 'Restaurant not found' });
  const user = users[req.userId];
  const userProfile = user ? user.profile : {};
  const eta = calculateETA(rest, userProfile.lat, userProfile.lng);

  res.json({ restaurant: { ...rest, calculatedETA: eta } });
});

app.get('/api/cart', authenticateUser, (req, res) => {
  const userId = req.userId;
  res.json({ cart: carts[userId] || { items: [], restaurantId: null, subtotal: 0, deliveryFee: 0, taxes: 0, total: 0 } });
});

app.post('/api/cart/add', authenticateUser, (req, res) => {
  const userId = req.userId;
  const { restaurantId, itemId, quantity = 1 } = req.body;

  let rest = restaurants.find(r => r.id === restaurantId);
  if (!rest) {
    for (const r of restaurants) {
      const match = r.menu.find(m => m.id === itemId);
      if (match) {
        rest = r;
        break;
      }
    }
  }
  if (!rest) return res.status(400).json({ error: 'Restaurant or item not found' });
  if (!rest.isOpen) return res.status(400).json({ error: 'Restaurant is closed and cannot accept orders' });

  const item = rest.menu.find(m => m.id === itemId);
  if (!item || !item.isAvailable) return res.status(400).json({ error: 'Item not found or unavailable' });

  if (!carts[userId]) {
    carts[userId] = { restaurantId: rest.id, items: [] };
  }

  if (carts[userId].restaurantId && carts[userId].restaurantId !== rest.id) {
    return res.status(400).json({ error: 'Cart contains items from another restaurant. Clear cart first.' });
  }

  carts[userId].restaurantId = rest.id;
  const existing = carts[userId].items.find(i => i.itemId === itemId);
  if (existing) {
    existing.quantity += quantity;
  } else {
    carts[userId].items.push({ itemId: item.id, name: item.name, price: item.price, quantity, isVeg: item.isVeg });
  }

  const subtotal = carts[userId].items.reduce((sum, i) => sum + (i.price * i.quantity), 0);
  const deliveryFee = 49;
  const taxes = Math.round(subtotal * 0.05);

  carts[userId].subtotal = subtotal;
  carts[userId].deliveryFee = deliveryFee;
  carts[userId].taxes = taxes;
  carts[userId].total = subtotal + deliveryFee + taxes;

  res.json({ success: true, cart: carts[userId] });
});

app.post('/api/cart/remove', authenticateUser, (req, res) => {
  const userId = req.userId;
  const { itemId } = req.body;
  if (!carts[userId]) return res.json({ cart: { items: [], subtotal: 0 } });

  carts[userId].items = carts[userId].items.filter(i => i.itemId !== itemId);
  if (carts[userId].items.length === 0) {
    carts[userId].restaurantId = null;
  }

  const subtotal = carts[userId].items.reduce((sum, i) => sum + (i.price * i.quantity), 0);
  const deliveryFee = subtotal > 0 ? 49 : 0;
  const taxes = Math.round(subtotal * 0.05);

  carts[userId].subtotal = subtotal;
  carts[userId].deliveryFee = deliveryFee;
  carts[userId].taxes = taxes;
  carts[userId].total = subtotal + deliveryFee + taxes;

  res.json({ success: true, cart: carts[userId] });
});

app.post('/api/cart/clear', authenticateUser, (req, res) => {
  const userId = req.userId;
  carts[userId] = { restaurantId: null, items: [], subtotal: 0, deliveryFee: 0, taxes: 0, total: 0 };
  res.json({ success: true, cart: carts[userId] });
});

const VALID_TRANSITIONS = {
  'PLACED': ['ACCEPTED', 'CANCELLED'],
  'ACCEPTED': ['PREPARING', 'CANCELLED'],
  'PREPARING': ['OUT_FOR_DELIVERY'],
  'OUT_FOR_DELIVERY': ['DELIVERED'],
  'DELIVERED': [],
  'CANCELLED': []
};

app.post('/api/orders', authenticateUser, (req, res) => {
  const userId = req.userId;
  const cart = carts[userId];
  if (!cart || !cart.items || cart.items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }

  const rest = restaurants.find(r => r.id === cart.restaurantId);
  if (rest && !rest.isOpen) {
    return res.status(400).json({ error: 'Closed restaurants cannot accept orders.' });
  }

  const orderId = 'ORD_' + Math.random().toString(36).substring(2, 9).toUpperCase();
  const timestamp = new Date().toISOString();

  const newOrder = {
    orderId,
    userId,
    restaurantId: cart.restaurantId,
    items: [...cart.items],
    subtotal: cart.subtotal,
    deliveryFee: cart.deliveryFee,
    taxes: cart.taxes,
    total: cart.total,
    status: 'PLACED',
    timestamps: { PLACED: timestamp },
    estimatedDeliveryMinutes: 30,
    createdAt: timestamp
  };

  orders[orderId] = newOrder;
  carts[userId] = { restaurantId: null, items: [], subtotal: 0, deliveryFee: 0, taxes: 0, total: 0 };

  res.json({ success: true, order: newOrder });
});

app.get('/api/orders/:orderId', authenticateUser, (req, res) => {
  const order = orders[req.params.orderId];
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.userId !== req.userId) return res.status(403).json({ error: 'Unauthorized access to order' });
  res.json({ order });
});

app.post('/api/orders/:orderId/transition', authenticateUser, (req, res) => {
  const { newStatus } = req.body;
  const order = orders[req.params.orderId];
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const currentStatus = order.status;
  const allowed = VALID_TRANSITIONS[currentStatus] || [];

  if (!allowed.includes(newStatus)) {
    return res.status(400).json({ error: `Invalid status transition from ${currentStatus} to ${newStatus}` });
  }

  order.status = newStatus;
  order.timestamps[newStatus] = new Date().toISOString();

  res.json({ success: true, order });
});

app.post('/api/eval/token', (req, res) => {
  const { diet, allergens, city, budget, address } = req.body;
  const userId = 'eval_' + Math.random().toString(36).substring(2, 9);
  const profile = {
    userId,
    name: 'Evaluation User',
    city: city || 'Hyderabad',
    address: address || 'Evaluation Address',
    lat: 17.3850,
    lng: 78.4867,
    diet: diet || 'veg',
    allergens: allergens || [],
    budget: budget || 500,
    maxDeliveryMinutes: 45
  };

  users[userId] = { userId, email: `${userId}@eval.twiggy.test`, passwordHash: 'eval_pass', profile };
  const token = jwt.sign({ userId, email: users[userId].email, isEval: true }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', service: 'Twiggy Commerce Backend Module 2', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Twiggy Commerce Backend (Module 2) running on port ${PORT}`);
});
