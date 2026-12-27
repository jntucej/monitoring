import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';

const API_BASE = 'http://localhost:4000/api';

function App() {
  const [userId, setUserId] = useState('user_vip');
  const [profile, setProfile] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [searchCity, setSearchCity] = useState('All');
  const [cart, setCart] = useState({ items: [], subtotal: 0, deliveryFee: 0, taxes: 0, total: 0, restaurantId: null });
  const [orderPreview, setOrderPreview] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [chatMessages, setChatMessages] = useState([
    { sender: 'genie', text: 'Hi Aarav! I am Twiggy Genie, your conversational AI food assistant. Try asking: "Find me spicy vegetarian food under ₹300."' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [toolTrace, setToolTrace] = useState([]);
  const chatEndRef = useRef(null);

  useEffect(() => {
    fetchProfile();
  }, [userId]);

  useEffect(() => {
    fetchRestaurants();
    fetchCart();
  }, [searchCity, userId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const fetchProfile = async () => {
    try {
      const res = await fetch(`${API_BASE}/users/profile`, { headers: { 'x-user-id': userId } });
      const data = await res.json();
      setProfile(data.profile);
      if (data.profile?.city) setSearchCity(data.profile.city);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRestaurants = async () => {
    try {
      const res = await fetch(`${API_BASE}/restaurants?city=${searchCity}`, { headers: { 'x-user-id': userId } });
      const data = await res.json();
      setRestaurants(data.restaurants || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCart = async () => {
    try {
      const res = await fetch(`${API_BASE}/cart`, { headers: { 'x-user-id': userId } });
      const data = await res.json();
      setCart(data.cart || { items: [], subtotal: 0, deliveryFee: 0, taxes: 0, total: 0, restaurantId: null });
    } catch (err) {
      console.error(err);
    }
  };

  const addToCart = async (restaurantId, itemId) => {
    try {
      const res = await fetch(`${API_BASE}/cart/add`, {
        method: 'POST',
        headers: { 'x-user-id': userId, 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantId, itemId, quantity: 1 })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error);
        return;
      }
      setCart(data.cart);
      addTrace('add_to_cart', { restaurantId, itemId }, data.cart);
    } catch (err) {
      console.error(err);
    }
  };

  const clearCart = async () => {
    try {
      const res = await fetch(`${API_BASE}/cart/clear`, {
        method: 'POST',
        headers: { 'x-user-id': userId }
      });
      const data = await res.json();
      setCart(data.cart);
      setOrderPreview(null);
      addTrace('clear_cart', {}, data.cart);
    } catch (err) {
      console.error(err);
    }
  };

  const addTrace = (toolName, args, result) => {
    setToolTrace(prev => [...prev, { time: new Date().toLocaleTimeString(), tool: toolName, args, result }]);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const userText = chatInput;
    setChatMessages(prev => [...prev, { sender: 'user', text: userText }]);
    setChatInput('');

    setTimeout(async () => {
      let reply = "";
      const lower = userText.toLowerCase();

      if (lower.includes('spicy') || lower.includes('vegetarian') || lower.includes('under')) {
        addTrace('search_restaurants', { city: searchCity, diet: profile?.diet, maxPrice: profile?.budget }, restaurants);
        reply = `I searched restaurants in ${searchCity} matching your profile (${profile?.diet}, budget ≤ ₹${profile?.budget}). I found Bawarchi Biryani House and Saravana Bhavan with matching dishes!`;
      } else if (lower.includes('add') || lower.includes('order paneer')) {
        const rest = restaurants[0];
        const item = rest?.menu.find(m => m.name.toLowerCase().includes('paneer') || m.name.toLowerCase().includes('dosa'));
        if (rest && item) {
          await addToCart(rest.id, item.id);
          reply = `Added ${item.name} (₹${item.price}) from ${rest.name} to your cart.`;
        } else {
          reply = `I couldn't find that specific item matching your profile. Please pick an item from the menu panel!`;
        }
      } else if (lower.includes('preview') || lower.includes('checkout') || lower.includes('cart')) {
        if (!cart.items || cart.items.length === 0) {
          reply = `Your cart is currently empty. Add some delicious dishes first!`;
        } else {
          setOrderPreview({
            restaurantName: restaurants.find(r => r.id === cart.restaurantId)?.name || 'Restaurant',
            items: cart.items,
            subtotal: cart.subtotal,
            deliveryFee: cart.deliveryFee,
            taxes: cart.taxes,
            total: cart.total,
            address: profile?.address || 'Hitech City, Hyderabad',
            estimatedDeliveryMinutes: 30
          });
          addTrace('preview_order', { userId }, cart);
          reply = `Here is your complete order preview. Please review the items, fees, and delivery address on the right panel, then confirm your order.`;
        }
      } else if (lower.includes('place') || lower.includes('confirm') || lower.includes('yes')) {
        if (!orderPreview && (!cart.items || cart.items.length === 0)) {
          reply = `Please preview your order before placing it.`;
        } else {
          try {
            const res = await fetch(`${API_BASE}/orders`, {
              method: 'POST',
              headers: { 'x-user-id': userId }
            });
            const data = await res.json();
            if (res.ok) {
              setActiveOrder(data.order);
              setOrderPreview(null);
              fetchCart();
              addTrace('place_order', { userId }, data.order);
              reply = `Order successfully placed! Order ID: ${data.order.orderId}. Total: ₹${data.order.total}. You can track your order status in real time.`;
            } else {
              reply = `Error placing order: ${data.error}`;
            }
          } catch (err) {
            reply = `Order placement failed.`;
          }
        }
      } else if (lower.includes('status') && activeOrder) {
        addTrace('track_order', { orderId: activeOrder.orderId }, activeOrder);
        reply = `Order ${activeOrder.orderId} is currently **${activeOrder.status}**. Estimated delivery in ${activeOrder.estimatedDeliveryMinutes} mins.`;
      } else {
        reply = `I understand you're looking for food. You can browse filtered menus on the left, ask me to add items, preview your order, or check live order status!`;
      }

      setChatMessages(prev => [...prev, { sender: 'genie', text: reply }]);
    }, 500);
  };

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', background: '#0f172a', minHeight: '100vh', color: '#f8fafc', display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: '#1e293b', borderBottom: '1px solid #334155', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '28px' }}>🧞</span>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold', color: '#f97316' }}>Twiggy Genie AI</h1>
            <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>Next-Gen Conversational Commerce Platform</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ background: '#334155', padding: '6px 12px', borderRadius: '8px', fontSize: '13px' }}>
            <span>City: </span>
            <select value={searchCity} onChange={e => setSearchCity(e.target.value)} style={{ background: 'transparent', color: 'white', border: 'none', fontWeight: 'bold', outline: 'none', cursor: 'pointer' }}>
              <option value="All" style={{ background: '#1e293b' }}>All Cities</option>
              <option value="Hyderabad" style={{ background: '#1e293b' }}>Hyderabad</option>
              <option value="Chennai" style={{ background: '#1e293b' }}>Chennai</option>
              <option value="Mumbai" style={{ background: '#1e293b' }}>Mumbai</option>
              <option value="Bangalore" style={{ background: '#1e293b' }}>Bangalore</option>
            </select>
          </div>
          <div style={{ background: '#334155', padding: '6px 12px', borderRadius: '8px', fontSize: '13px' }}>
            <span>Profile: </span>
            <select value={userId} onChange={e => setUserId(e.target.value)} style={{ background: 'transparent', color: 'white', border: 'none', fontWeight: 'bold', outline: 'none', cursor: 'pointer' }}>
              <option value="user_vip" style={{ background: '#1e293b' }}>Aarav Sharma (Veg, ₹500)</option>
              <option value="default_user" style={{ background: '#1e293b' }}>Guest User</option>
            </select>
          </div>
          {profile && (
            <div style={{ fontSize: '12px', background: '#0284c7', color: 'white', padding: '4px 10px', borderRadius: '6px' }}>
              Diet: {profile.diet} | Budget: ₹{profile.budget}
            </div>
          )}
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr 380px', flex: 1, gap: '16px', padding: '16px', maxWidth: '1800px', width: '100%', margin: '0 auto', boxSizing: 'border-box', height: 'calc(100vh - 90px)' }}>
        
        <div style={{ background: '#1e293b', borderRadius: '12px', border: '1px solid #334155', padding: '16px', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
          <h2 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#f97316' }}>Filtered Restaurants ({restaurants.length})</h2>
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {restaurants.map(rest => (
              <div key={rest.id} style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h3 style={{ margin: '0 0 4px 0', fontSize: '15px' }}>{rest.name}</h3>
                    <p style={{ margin: '0 0 6px 0', fontSize: '12px', color: '#94a3b8' }}>{rest.cuisine} • ⭐ {rest.rating} • ⏱️ {rest.calculatedETA} mins</p>
                  </div>
                </div>
                <div style={{ marginTop: '8px', borderTop: '1px dashed #334155', paddingTop: '8px' }}>
                  {rest.menu.map(item => (
                    <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #1e293b', fontSize: '13px' }}>
                      <div>
                        <div style={{ fontWeight: '500' }}>{item.name} {item.isVeg ? '🟢' : '🔴'}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>₹{item.price} • {item.calories} kcal</div>
                      </div>
                      <button 
                        onClick={() => addToCart(rest.id, item.id)}
                        style={{ background: '#f97316', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
                      >
                        + Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ background: '#1e293b', borderRadius: '12px', border: '1px solid #334155', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {chatMessages.map((msg, idx) => (
              <div key={idx} style={{ 
                alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                background: msg.sender === 'user' ? '#f97316' : '#334155',
                color: 'white',
                padding: '12px 16px',
                borderRadius: '12px',
                maxWidth: '80%',
                fontSize: '14px',
                lineHeight: '1.5'
              }}>
                {msg.text}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <div style={{ background: '#0f172a', borderTop: '1px solid #334155', padding: '10px 16px', maxHeight: '120px', overflowY: 'auto', fontSize: '11px', fontFamily: 'monospace', color: '#38bdf8' }}>
            <div style={{ fontWeight: 'bold', color: '#94a3b8', marginBottom: '4px' }}>⚡ MCP Tool Execution Trace:</div>
            {toolTrace.length === 0 ? <div style={{ color: '#64748b' }}>No tool calls executed yet in this session.</div> : (
              toolTrace.map((t, idx) => (
                <div key={idx} style={{ marginBottom: '2px' }}>
                  [{t.time}] <span style={{ color: '#f97316' }}>{t.tool}</span>({JSON.stringify(t.args)})
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendMessage} style={{ padding: '12px 16px', background: '#1e293b', borderTop: '1px solid #334155', display: 'flex', gap: '8px' }}>
            <input 
              type="text" 
              placeholder="Ask Genie (e.g. 'Find vegetarian food under ₹300', 'Preview order')..." 
              value={chatInput} 
              onChange={e => setChatInput(e.target.value)}
              style={{ flex: 1, background: '#0f172a', border: '1px solid #475569', borderRadius: '8px', padding: '12px', color: 'white', fontSize: '14px', outline: 'none' }}
            />
            <button type="submit" style={{ background: '#f97316', color: 'white', border: 'none', padding: '0 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}>
              Send
            </button>
          </form>
        </div>

        <div style={{ background: '#1e293b', borderRadius: '12px', border: '1px solid #334155', padding: '16px', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
          <h2 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#f97316' }}>🛒 Live Cart & Checkout</h2>
          
          <div style={{ flex: 1, overflowY: 'auto', marginBottom: '12px', borderBottom: '1px solid #334155', paddingBottom: '12px' }}>
            {(!cart.items || cart.items.length === 0) ? (
              <p style={{ color: '#94a3b8', fontSize: '13px', textAlign: 'center', marginTop: '20px' }}>Your cart is empty.</p>
            ) : (
              <div>
                {cart.items.map(item => (
                  <div key={item.itemId} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '13px' }}>
                    <span>{item.name} x {item.quantity}</span>
                    <span style={{ fontWeight: 'bold' }}>₹{item.price * item.quantity}</span>
                  </div>
                ))}
                <div style={{ marginTop: '12px', borderTop: '1px solid #334155', paddingTop: '8px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8' }}><span>Subtotal:</span><span>₹{cart.subtotal}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8' }}><span>Delivery Fee:</span><span>₹{cart.deliveryFee}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8' }}><span>Taxes (5%):</span><span>₹{cart.taxes}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '14px', marginTop: '6px', color: '#f97316' }}>
                    <span>Total:</span><span>₹{cart.total}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button 
              onClick={() => {
                if (cart.items.length > 0) {
                  setOrderPreview({
                    restaurantName: restaurants.find(r => r.id === cart.restaurantId)?.name || 'Restaurant',
                    items: cart.items,
                    subtotal: cart.subtotal,
                    deliveryFee: cart.deliveryFee,
                    taxes: cart.taxes,
                    total: cart.total,
                    address: profile?.address || 'Hitech City, Hyderabad',
                    estimatedDeliveryMinutes: 30
                  });
                }
              }}
              disabled={!cart.items || cart.items.length === 0}
              style={{ flex: 1, background: '#0284c7', color: 'white', border: 'none', padding: '8px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px', opacity: cart.items?.length ? 1 : 0.5 }}
            >
              Preview Order
            </button>
            <button 
              onClick={clearCart}
              style={{ background: '#dc2626', color: 'white', border: 'none', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}
            >
              Clear
            </button>
          </div>

          {orderPreview && (
            <div style={{ background: '#0f172a', border: '1px solid #0284c7', borderRadius: '8px', padding: '12px', fontSize: '12px', marginBottom: '12px' }}>
              <h3 style={{ margin: '0 0 6px 0', color: '#38bdf8', fontSize: '14px' }}>📋 Mandatory Order Preview</h3>
              <p style={{ margin: '0 0 4px 0', color: '#94a3b8' }}>Restaurant: <b>{orderPreview.restaurantName}</b></p>
              <p style={{ margin: '0 0 8px 0', color: '#94a3b8' }}>Delivery Address: <b>{orderPreview.address}</b></p>
              <div style={{ borderTop: '1px dashed #334155', paddingTop: '6px', marginBottom: '8px' }}>
                {orderPreview.items.map(i => (
                  <div key={i.itemId} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                    <span>{i.name} x {i.quantity}</span><span>₹{i.price * i.quantity}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '13px', color: '#f97316', marginBottom: '10px' }}>
                <span>Final Total:</span><span>₹{orderPreview.total}</span>
              </div>
              <button 
                onClick={async () => {
                  const res = await fetch(`${API_BASE}/orders`, { method: 'POST', headers: { 'x-user-id': userId } });
                  const data = await res.json();
                  if (res.ok) {
                    setActiveOrder(data.order);
                    setOrderPreview(null);
                    fetchCart();
                    alert(`Order successfully placed! ID: ${data.order.orderId}`);
                  }
                }}
                style={{ width: '100%', background: '#16a34a', color: 'white', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
              >
                Approve & Place Order 🚀
              </button>
            </div>
          )}

          {activeOrder && (
            <div style={{ background: '#064e3b', border: '1px solid #10b981', borderRadius: '8px', padding: '12px', fontSize: '12px', color: '#d1fae5' }}>
              <h3 style={{ margin: '0 0 4px 0', color: '#34d399', fontSize: '14px' }}>📦 Live Order Tracking</h3>
              <p style={{ margin: '0 0 4px 0' }}>Order ID: <b>{activeOrder.orderId}</b></p>
              <p style={{ margin: '0 0 4px 0' }}>Status: <b style={{ color: '#f59e0b' }}>{activeOrder.status}</b></p>
              <p style={{ margin: '0 0 0' }}>Estimated Delivery: <b>{activeOrder.estimatedDeliveryMinutes} mins</b></p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default App;
