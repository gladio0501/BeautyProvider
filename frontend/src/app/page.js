'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import SalonModal from '@/components/SalonModal';

// Dynamically import Leaflet Map component with SSR disabled
const Map = dynamic(() => import('@/components/Map'), { ssr: false });

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [salons, setSalons] = useState([]);
  const [selectedSalon, setSelectedSalon] = useState(null);
  const [activeModalSalonId, setActiveModalSalonId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter States
  const [serviceQuery, setServiceQuery] = useState('');
  const [district, setDistrict] = useState('All');
  const [maxPrice, setMaxPrice] = useState(500); // Default to 500 (max)
  const [bounds, setBounds] = useState(null);
  const [minRating, setMinRating] = useState(0);
  const [priceRangeFilter, setPriceRangeFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Live Scraper Pipeline States
  const [scrapeQuery, setScrapeQuery] = useState('beauty salons');
  const [scrapeDistrict, setScrapeDistrict] = useState('Mokotów');
  const [scrapeLimit, setScrapeLimit] = useState(3);
  const [scrapingStatus, setScrapingStatus] = useState('idle'); // idle, scraping, success, error
  const [scrapingCount, setScrapingCount] = useState(0);

  // Stabilize bounds updates to prevent layout-triggered infinite render loops
  const handleBoundsChange = useCallback((newBounds) => {
    setBounds((prevBounds) => {
      if (!prevBounds) return newBounds;
      const eps = 0.00001; // ~1 meter tolerance threshold
      const isSame =
        Math.abs(prevBounds.min_lat - newBounds.min_lat) < eps &&
        Math.abs(prevBounds.max_lat - newBounds.max_lat) < eps &&
        Math.abs(prevBounds.min_lng - newBounds.min_lng) < eps &&
        Math.abs(prevBounds.max_lng - newBounds.max_lng) < eps;

      return isSame ? prevBounds : newBounds;
    });
  }, []);

  // Set mounted status on client load
  useEffect(() => {
    setMounted(true);
  }, []);

  // Fetch salons from the API (Debounced)
  const fetchSalons = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();

      // Bounding box coordinates
      if (bounds) {
        params.append('min_lat', bounds.min_lat.toFixed(6));
        params.append('max_lat', bounds.max_lat.toFixed(6));
        params.append('min_lng', bounds.min_lng.toFixed(6));
        params.append('max_lng', bounds.max_lng.toFixed(6));
      }

      // District Filter
      if (district && district !== 'All') {
        params.append('district', district);
      }

      // Service Name Search Query
      if (serviceQuery.trim()) {
        params.append('service_query', serviceQuery.trim());
      }

      // Max Price Filter
      if (maxPrice < 500) {
        params.append('max_price', maxPrice.toString());
      }

      const url = `http://localhost:8000/api/salons?${params.toString()}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error('Could not retrieve salon data.');
      }
      const data = await res.json();
      setSalons(data);
      setError(null);
    } catch (err) {
      console.error(err);
      setError('API connection failed. Please ensure the backend server is running at http://localhost:8000');
    } finally {
      setLoading(false);
    }
  };

  // Debounced execution when filters or bounds change
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchSalons();
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [bounds, district, serviceQuery, maxPrice]);

  // Callback when a salon gets edited/saved in the modal
  const handleSalonUpdated = (updatedSalon) => {
    // Update local state lists instantly for responsive visual experience
    setSalons((prev) =>
      prev.map((s) => (s.id === updatedSalon.id ? { ...s, ...updatedSalon } : s))
    );
    if (selectedSalon && selectedSalon.id === updatedSalon.id) {
      setSelectedSalon((prev) => ({ ...prev, ...updatedSalon }));
    }
    // Quietly trigger a fresh refetch of the list to ensure synchronized database values
    fetchSalons();
  };

  // Reset all filters to default
  const handleResetFilters = () => {
    setServiceQuery('');
    setDistrict('All');
    setMaxPrice(500);
    setMinRating(0);
    setPriceRangeFilter('All');
    setCategoryFilter('All');
  };

  // Category helper mapping salon names to treatment filters
  const getCategoryDetailsForFilter = (name = "") => {
    const n = name.toLowerCase();
    if (
      n.includes('lash') || 
      n.includes('brow') || 
      n.includes('rzęs') || 
      n.includes('brwi') || 
      n.includes('makijaż') || 
      n.includes('makeup') || 
      n.includes('wizaż')
    ) {
      return 'Lash';
    }
    if (
      n.includes('nail') || 
      n.includes('manicure') || 
      n.includes('pedicure') || 
      n.includes('paznok') || 
      n.includes('hybryd') || 
      n.includes('pazur')
    ) {
      return 'Nails';
    }
    if (
      n.includes('hair') || 
      n.includes('fryzjer') || 
      n.includes('barber') || 
      n.includes('strzyż') || 
      n.includes('fryzur') || 
      n.includes('czesanie') || 
      n.includes('koloryz') || 
      n.includes('salon fryzjerski')
    ) {
      return 'Hair';
    }
    if (
      n.includes('spa') || 
      n.includes('skin') || 
      n.includes('massage') || 
      n.includes('masaż') || 
      n.includes('clinic') || 
      n.includes('kosmetyc') || 
      n.includes('twarz') || 
      n.includes('terap') || 
      n.includes('estetycz') || 
      n.includes('gabinet') || 
      n.includes('odnowa') || 
      n.includes('ciało')
    ) {
      return 'Spa';
    }
    return 'Other';
  };

  // Memoized Filtered Salons list with edge-case handling for missing price range/rating
  const filteredSalons = useMemo(() => {
    return salons.filter(salon => {
      // 1. Rating Filter (gracefully fallback to 0/N/A if rating is missing)
      if (minRating > 0) {
        const parsedRating = salon.rating ? parseFloat(salon.rating) : 0;
        if (parsedRating < minRating) {
          return false;
        }
      }

      // 2. Price Range Filter (gracefully handles edge cases of missing or custom price range values)
      if (priceRangeFilter !== 'All') {
        const salonPriceRange = (salon.price_range || '').trim();
        if (priceRangeFilter === 'Unspecified') {
          if (salonPriceRange === '$' || salonPriceRange === '$$' || salonPriceRange === '$$$') {
            return false;
          }
        } else {
          if (salonPriceRange !== priceRangeFilter) {
            return false;
          }
        }
      }

      // 3. Category Filter
      if (categoryFilter !== 'All') {
        const cat = getCategoryDetailsForFilter(salon.name);
        if (cat !== categoryFilter) {
          return false;
        }
      }

      return true;
    });
  }, [salons, minRating, priceRangeFilter, categoryFilter]);

  // Submit background ingestion job to FastAPI and refresh when done
  const handleTriggerScrape = async () => {
    try {
      setScrapingStatus('scraping');
      const searchQuery = scrapeDistrict === 'All'
        ? `${scrapeQuery}, Warszawa`
        : `${scrapeQuery} ${scrapeDistrict}, Warszawa`;
      
      const res = await fetch('http://localhost:8000/api/scrape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: searchQuery,
          limit: scrapeLimit
        })
      });

      if (!res.ok) {
        throw new Error('Scraper execution failed');
      }

      const result = await res.json();
      setScrapingCount(result.ingested);
      setScrapingStatus('success');
      
      // Instantly load new items from the database
      fetchSalons();
      
      setTimeout(() => {
        setScrapingStatus('idle');
      }, 4000);
    } catch (err) {
      console.error(err);
      setScrapingStatus('error');
      setTimeout(() => {
        setScrapingStatus('idle');
      }, 4000);
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans">
      {/* LEFT SIDEBAR: Search, Filter, and Card List */}
      <aside className="w-full md:w-[420px] h-[55vh] md:h-full flex flex-col border-b md:border-b-0 md:border-r border-zinc-900 bg-zinc-950/80 backdrop-blur-lg z-10 shrink-0 overflow-hidden shadow-2xl">
        {/* Sidebar Header */}
        <div className="p-5 border-b border-zinc-900 bg-zinc-950/90">
          <h1 className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 bg-clip-text text-transparent">
            Warsaw Salon Explorer
          </h1>
          <p className="text-[11px] text-zinc-400 mt-1">
            Discover premium beauty salons, spas, & nail bars across Warsaw.
          </p>
        </div>

        {/* Filters Widget (Glassmorphic Container) */}
        <div className="p-4 mx-4 mt-4 bg-zinc-900/30 border border-zinc-800/80 rounded-2xl space-y-3.5 backdrop-blur-md">
          {/* Service Search Input */}
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
              Treatment Search
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="e.g. Manicure, Strzyżenie, Masaż..."
                value={serviceQuery}
                onChange={(e) => setServiceQuery(e.target.value)}
                className="w-full bg-zinc-950/90 border border-zinc-800/80 focus:border-pink-500 focus:ring-1 focus:ring-pink-500 rounded-xl pl-9 pr-3 py-2 text-xs text-zinc-100 outline-none transition-all duration-200"
              />
              <svg
                className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* District Dropdown */}
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                District
              </label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full bg-zinc-950/90 border border-zinc-800/80 focus:border-pink-500 rounded-xl px-2.5 py-2 text-xs text-zinc-200 outline-none transition-all duration-200"
              >
                <option value="All">All Warsaw</option>
                <option value="Bemowo">Bemowo</option>
                <option value="Białołęka">Białołęka</option>
                <option value="Bielany">Bielany</option>
                <option value="Mokotów">Mokotów</option>
                <option value="Ochota">Ochota</option>
                <option value="Praga-Południe">Praga-Południe</option>
                <option value="Praga-Północ">Praga-Północ</option>
                <option value="Rembertów">Rembertów</option>
                <option value="Śródmieście">Śródmieście</option>
                <option value="Targówek">Targówek</option>
                <option value="Ursus">Ursus</option>
                <option value="Ursynów">Ursynów</option>
                <option value="Wawer">Wawer</option>
                <option value="Wesoła">Wesoła</option>
                <option value="Wilanów">Wilanów</option>
                <option value="Włochy">Włochy</option>
                <option value="Wola">Wola</option>
                <option value="Żoliborz">Żoliborz</option>
              </select>
            </div>

            {/* Category Dropdown */}
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full bg-zinc-950/90 border border-zinc-800/80 focus:border-pink-500 rounded-xl px-2.5 py-2 text-xs text-zinc-200 outline-none transition-all duration-200"
              >
                <option value="All">All Categories</option>
                <option value="Hair">Hair / Fryzjer</option>
                <option value="Nails">Nails / Paznokcie</option>
                <option value="Lash">Lash & Brow / Rzęsy</option>
                <option value="Spa">Spa & Massage</option>
                <option value="Other">Other / Fallback</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Price Tier Dropdown */}
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                Price Tier
              </label>
              <select
                value={priceRangeFilter}
                onChange={(e) => setPriceRangeFilter(e.target.value)}
                className="w-full bg-zinc-950/90 border border-zinc-800/80 focus:border-pink-500 rounded-xl px-2.5 py-2 text-xs text-zinc-200 outline-none transition-all duration-200"
              >
                <option value="All">Any Tier</option>
                <option value="$">Budget ($)</option>
                <option value="$$">Moderate ($$)</option>
                <option value="$$$">Premium ($$$)</option>
                <option value="Unspecified">Unspecified (None)</option>
              </select>
            </div>

            {/* Rating Dropdown */}
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                Min Rating
              </label>
              <select
                value={minRating}
                onChange={(e) => setMinRating(parseFloat(e.target.value))}
                className="w-full bg-zinc-950/90 border border-zinc-800/80 focus:border-pink-500 rounded-xl px-2.5 py-2 text-xs text-zinc-200 outline-none transition-all duration-200"
              >
                <option value="0">Any Rating</option>
                <option value="4.3">⭐ 4.3 & Up</option>
                <option value="4.5">⭐ 4.5 & Up</option>
                <option value="4.7">⭐ 4.7 & Up</option>
                <option value="4.9">⭐ 4.9 & Up</option>
              </select>
            </div>
          </div>

          {/* Price Range Slider */}
          <div>
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
              <span>Max Service Price</span>
              <span className="text-pink-400 font-bold">
                {maxPrice === 500 ? 'Any Price' : `${maxPrice} PLN`}
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="500"
              step="10"
              value={maxPrice}
              onChange={(e) => setMaxPrice(parseInt(e.target.value))}
              className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
            />
            <div className="flex justify-between text-[9px] text-zinc-500 mt-1">
              <span>10 PLN</span>
              <span>250 PLN</span>
              <span>500 PLN+</span>
            </div>
          </div>

          {/* Clear Filters Option */}
          <div>
            <button
              onClick={handleResetFilters}
              className="w-full border border-zinc-850 hover:border-zinc-750 bg-zinc-950/40 hover:bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 rounded-xl py-2 text-xs font-semibold transition-all duration-200"
            >
              Clear Filters
            </button>
          </div>

          {/* LIVE CRAWLER WIDGET (Glassmorphic Accent Container) */}
          <div className="p-4 mx-4 mt-2 bg-zinc-900/10 border border-zinc-800/60 rounded-2xl space-y-3 backdrop-blur-md">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-pink-500 tracking-wider uppercase flex items-center">
                  <span className="animate-pulse mr-1.5 h-2 w-2 rounded-full bg-pink-500"></span>
                  Live Maps Ingestion
                </h3>
              </div>
              <p className="text-[10px] text-zinc-400 mt-1">
                Populate your map with real listings from Google Maps.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                  Query
                </label>
                <input
                  type="text"
                  placeholder="e.g. beauty salons"
                  value={scrapeQuery}
                  onChange={(e) => setScrapeQuery(e.target.value)}
                  className="w-full bg-zinc-950/90 border border-zinc-850 focus:border-pink-500 rounded-xl px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
                  disabled={scrapingStatus === 'scraping'}
                />
              </div>

              <div>
                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                  District
                </label>
                <select
                  value={scrapeDistrict}
                  onChange={(e) => setScrapeDistrict(e.target.value)}
                  className="w-full bg-zinc-950/90 border border-zinc-850 focus:border-pink-500 rounded-xl px-2 py-1.5 text-xs text-zinc-200 outline-none"
                  disabled={scrapingStatus === 'scraping'}
                >
                  <option value="All">Full Warsaw (Entire City)</option>
                  <option value="Bemowo">Bemowo</option>
                  <option value="Białołęka">Białołęka</option>
                  <option value="Bielany">Bielany</option>
                  <option value="Mokotów">Mokotów</option>
                  <option value="Ochota">Ochota</option>
                  <option value="Praga-Południe">Praga-Południe</option>
                  <option value="Praga-Północ">Praga-Północ</option>
                  <option value="Rembertów">Rembertów</option>
                  <option value="Śródmieście">Śródmieście</option>
                  <option value="Targówek">Targówek</option>
                  <option value="Ursus">Ursus</option>
                  <option value="Ursynów">Ursynów</option>
                  <option value="Wawer">Wawer</option>
                  <option value="Wesoła">Wesoła</option>
                  <option value="Wilanów">Wilanów</option>
                  <option value="Włochy">Włochy</option>
                  <option value="Wola">Wola</option>
                  <option value="Żoliborz">Żoliborz</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2.5">
              <div className="w-[30%] shrink-0">
                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                  Limit
                </label>
                <select
                  value={scrapeLimit}
                  onChange={(e) => setScrapeLimit(parseInt(e.target.value))}
                  className="w-full bg-zinc-950/90 border border-zinc-850 focus:border-pink-500 rounded-xl px-2 py-1.5 text-xs text-zinc-200 outline-none"
                  disabled={scrapingStatus === 'scraping'}
                >
                  <option value="1">1 Salon</option>
                  <option value="3">3 Salons</option>
                  <option value="5">5 Salons</option>
                  <option value="10">10 Salons</option>
                  <option value="15">15 Salons</option>
                  <option value="20">20 Salons</option>
                  <option value="30">30 Salons</option>
                  <option value="50">50 Salons</option>
                </select>
              </div>

              <div className="flex-1 pt-3">
                <button
                  onClick={handleTriggerScrape}
                  disabled={scrapingStatus === 'scraping'}
                  className={`w-full text-xs font-bold py-1.5 px-3 rounded-xl transition-all duration-200 flex items-center justify-center ${
                    scrapingStatus === 'scraping'
                      ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                      : scrapingStatus === 'success'
                      ? 'bg-emerald-650 hover:bg-emerald-650 text-white shadow-lg shadow-emerald-950/30'
                      : scrapingStatus === 'error'
                      ? 'bg-rose-700 hover:bg-rose-600 text-white'
                      : 'bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white shadow-lg shadow-pink-950/20'
                  }`}
                >
                  {scrapingStatus === 'scraping' ? (
                    <>
                      <div className="w-3 h-3 border border-zinc-400 border-t-transparent rounded-full animate-spin mr-1.5"></div>
                      Ingesting...
                    </>
                  ) : scrapingStatus === 'success' ? (
                    `Added ${scrapingCount}!`
                  ) : scrapingStatus === 'error' ? (
                    'Error. Retry?'
                  ) : (
                    'Run Live Scraper'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Salon List Header */}
        <div className="px-5 pt-4 pb-2 flex items-center justify-between">
          <h2 className="text-xs font-bold text-zinc-400 tracking-wider uppercase">
            {loading ? 'Searching...' : `Matching Salons (${filteredSalons.length})`}
          </h2>
          {bounds && (
            <span className="text-[10px] text-zinc-500 italic">
              Filtered by map view
            </span>
          )}
        </div>

        {/* Scrollable Salon Cards */}
        <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3">
          {error ? (
            <div className="p-6 text-center bg-zinc-900/20 border border-zinc-900 rounded-xl">
              <svg
                className="w-8 h-8 text-rose-500 mx-auto mb-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <p className="text-xs text-rose-400 font-semibold">{error}</p>
            </div>
          ) : loading && salons.length === 0 ? (
            /* SKELETON LOADERS */
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-zinc-900/20 border border-zinc-900 rounded-xl p-4 space-y-3 animate-pulse"
              >
                <div className="h-4 bg-zinc-800 rounded w-2/3"></div>
                <div className="h-3 bg-zinc-850 rounded w-1/2"></div>
                <div className="flex justify-between pt-2">
                  <div className="h-3 bg-zinc-850 rounded w-1/4"></div>
                  <div className="h-3 bg-zinc-850 rounded w-1/4"></div>
                </div>
              </div>
            ))
          ) : filteredSalons.length === 0 ? (
            <div className="p-8 text-center text-zinc-500 bg-zinc-900/10 border border-zinc-900 rounded-2xl">
              <svg
                className="w-7 h-7 mx-auto text-zinc-600 mb-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
              <p className="text-xs font-semibold">No salons match current filters.</p>
              <p className="text-[10px] text-zinc-600 mt-1">
                Try dragging the map, searching a different treatment, or adjusting the price threshold.
              </p>
            </div>
          ) : (
            filteredSalons.map((salon) => {
              const isSelected = selectedSalon?.id === salon.id;
              return (
                <div
                  key={salon.id}
                  onClick={() => {
                    setSelectedSalon(salon);
                    setActiveModalSalonId(salon.id);
                  }}
                  className={`group relative bg-zinc-900/30 border backdrop-blur-sm rounded-xl p-4 transition-all duration-300 hover:scale-[1.01] hover:bg-zinc-900/60 cursor-pointer shadow-lg ${
                    isSelected
                      ? 'border-pink-500/50 bg-pink-950/5'
                      : 'border-zinc-900 hover:border-zinc-800/80'
                  }`}
                >
                  {/* Glowing Ring Effect on Hover */}
                  <div
                    className={`absolute inset-0 rounded-xl border border-transparent group-hover:border-pink-500/10 transition-colors pointer-events-none ${
                      isSelected ? 'border-pink-500/20' : ''
                    }`}
                  />

                  {/* Card Title & Price Indicators */}
                  <div className="flex items-start justify-between">
                    <h3 className="font-bold text-sm text-zinc-100 group-hover:text-pink-500 transition-colors duration-200 pr-2">
                      {salon.name}
                    </h3>
                    <span className="text-xs font-bold text-pink-400 shrink-0">
                      {salon.price_range || '$$'}
                    </span>
                  </div>

                  {/* Card Address */}
                  <p className="text-[11px] text-zinc-400 mt-1.5 truncate">
                    {salon.address}
                  </p>

                  {/* Card Metadata Footer */}
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-zinc-900/60 text-xs">
                    <span className="flex items-center text-amber-400 font-semibold">
                      ⭐ <span className="ml-1 text-zinc-200">{salon.rating ? salon.rating.toFixed(1) : 'N/A'}</span>
                      <span className="ml-1 text-[10px] text-zinc-500 font-normal">
                        ({salon.reviews_count} reviews)
                      </span>
                    </span>

                    <span className="text-[10px] text-zinc-500 font-medium px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
                      {salon.district}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: Leaflet Map Visualizer */}
      <main className="flex-1 h-[45vh] md:h-full relative bg-zinc-950">
        {mounted ? (
          <Map
            salons={filteredSalons}
            selectedSalon={selectedSalon}
            onSelectSalon={(salon) => {
              setSelectedSalon(salon);
              setActiveModalSalonId(salon.id);
            }}
            onBoundsChange={handleBoundsChange}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-950">
            <div className="w-8 h-8 border-2 border-pink-500 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-sm text-zinc-500 mt-2">Loading Map Canvas...</span>
          </div>
        )}
      </main>

      {/* DETAIL MODAL PANEL */}
      {activeModalSalonId && (
        <SalonModal
          salonId={activeModalSalonId}
          onClose={() => {
            setActiveModalSalonId(null);
            setSelectedSalon(null);
          }}
          onSalonUpdated={handleSalonUpdated}
        />
      )}
    </div>
  );
}
