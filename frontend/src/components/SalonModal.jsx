'use client';

import { useState, useEffect } from 'react';

// Google Colored 'G' SVG Icon
const GoogleIcon = () => (
  <svg className="w-3.5 h-3.5 mr-1" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
);

// Booksy SVG Icon (Teal Styled 'b')
const BooksyIcon = () => (
  <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded bg-teal-400 text-zinc-950 font-extrabold text-[10px] mr-1 select-none">
    b
  </span>
);

export default function SalonModal({ salonId, onClose, onSalonUpdated }) {
  const [salon, setSalon] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit Mode States
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editRating, setEditRating] = useState(5.0);
  const [editPhone, setEditPhone] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editPriceRange, setEditPriceRange] = useState('$$');

  // Simulated Review States
  const [simulatedAuthor, setSimulatedAuthor] = useState('');
  const [simulatedRating, setSimulatedRating] = useState(5);
  const [simulatedText, setSimulatedText] = useState('');
  const [simulatedSource, setSimulatedSource] = useState('Google');

  const [saving, setSaving] = useState(false);

  // Fetch full details of the salon
  const fetchSalonDetails = async () => {
    try {
      setLoading(true);
      const res = await fetch(`http://localhost:8000/api/salons/${salonId}`);
      if (!res.ok) {
        throw new Error('Failed to load salon details');
      }
      const data = await res.json();
      setSalon(data);
      
      // Initialize edit fields
      setEditName(data.name || '');
      setEditAddress(data.address || '');
      setEditRating(data.rating || 5.0);
      setEditPhone(data.phone || '');
      setEditWebsite(data.website || '');
      setEditPriceRange(data.price_range || '$$');
      
      setError(null);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (salonId) {
      fetchSalonDetails();
      setIsEditing(false);
      // Reset simulated review
      setSimulatedAuthor('');
      setSimulatedRating(5);
      setSimulatedText('');
      setSimulatedSource('Google');
    }
  }, [salonId]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editName.trim() || !editAddress.trim()) {
      alert('Name and Address are required.');
      return;
    }

    const ratingVal = parseFloat(editRating);
    if (isNaN(ratingVal) || ratingVal < 1.0 || ratingVal > 5.0) {
      alert('Rating must be a number between 1.0 and 5.0');
      return;
    }

    try {
      setSaving(true);

      // Create simulated review array if provided
      let updatedReviews = [...(salon.reviews || [])];
      let newReviewsCount = salon.reviews_count || 0;

      if (simulatedAuthor.trim() && simulatedText.trim()) {
        const newReview = {
          author: simulatedAuthor.trim(),
          rating: parseFloat(simulatedRating),
          text: simulatedText.trim(),
          timestamp: new Date().toLocaleDateString('pl-PL'),
          source: simulatedSource,
        };
        updatedReviews.unshift(newReview); // Put new review at the top
        newReviewsCount += 1;
      }

      // Create patch payload
      const payload = {
        name: editName.trim(),
        address: editAddress.trim(),
        rating: ratingVal,
        phone: editPhone.trim() || null,
        website: editWebsite.trim() || null,
        price_range: editPriceRange,
        reviews_count: newReviewsCount,
        reviews: updatedReviews,
      };

      const res = await fetch(`http://localhost:8000/api/salons/${salonId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error('Failed to update salon');
      }

      const updatedSalon = await res.json();
      
      // Update local state and parent list
      setSalon(updatedSalon);
      onSalonUpdated(updatedSalon);
      setIsEditing(false);
      
      // Reset simulated review form
      setSimulatedAuthor('');
      setSimulatedRating(5);
      setSimulatedText('');
      setSimulatedSource('Google');
      
      alert('Salon details updated successfully!');
    } catch (err) {
      console.error(err);
      alert('Error updating salon: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!salonId) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      {/* Modal Card Container */}
      <div 
        className="bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 p-6 bg-zinc-900/50">
          <div>
            {isEditing ? (
              <h2 className="text-xl font-bold text-pink-500">Edit Salon Details</h2>
            ) : (
              <>
                <h2 className="text-xl font-bold text-zinc-100">{loading ? 'Loading...' : salon?.name}</h2>
                {salon && (
                  <p className="text-xs text-zinc-400 mt-1 flex items-center gap-2">
                    <span>{salon.address}</span>
                    <span>•</span>
                    <span className="text-pink-400 font-semibold">{salon.district}</span>
                  </p>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {salon && !loading && (
              <button
                type="button"
                onClick={() => setIsEditing(!isEditing)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 ${
                  isEditing 
                    ? 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-750' 
                    : 'bg-pink-600/10 border-pink-500/30 text-pink-400 hover:bg-pink-600/20'
                }`}
              >
                {isEditing ? 'Cancel Edit' : 'Edit Mode'}
              </button>
            )}
            <button
              onClick={onClose}
              className="text-zinc-400 hover:text-zinc-100 bg-zinc-900 border border-zinc-800 hover:border-zinc-750 p-2 rounded-full transition-colors duration-200"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="w-8 h-8 border-2 border-pink-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm text-zinc-400">Fetching salon metadata...</span>
            </div>
          )}

          {error && (
            <div className="text-center py-12 text-rose-400">
              <p className="font-semibold">Error Loading Details</p>
              <p className="text-sm mt-2">{error}</p>
            </div>
          )}

          {salon && !loading && (
            <>
              {isEditing ? (
                /* EDIT MODE FORM */
                <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left Column: Basic details */}
                  <div className="space-y-4 bg-zinc-900/40 border border-zinc-800/80 p-5 rounded-xl">
                    <h3 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2 mb-4">Core Metadata</h3>
                    
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Salon Name *</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 focus:ring-1 focus:ring-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Address *</label>
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 focus:ring-1 focus:ring-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Rating (1.0 - 5.0) *</label>
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          max="5"
                          value={editRating}
                          onChange={(e) => setEditRating(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 focus:ring-1 focus:ring-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Price Range</label>
                        <select
                          value={editPriceRange}
                          onChange={(e) => setEditPriceRange(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                        >
                          <option value="$">$ (Budget)</option>
                          <option value="$$">$$ (Moderate)</option>
                          <option value="$$$">$$$ (Premium)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Phone Number</label>
                        <input
                          type="text"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Website URL</label>
                        <input
                          type="text"
                          value={editWebsite}
                          onChange={(e) => setEditWebsite(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Simulated review creator */}
                  <div className="space-y-4 bg-zinc-900/40 border border-zinc-800/80 p-5 rounded-xl flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2 mb-4 flex items-center justify-between">
                        <span>Add Simulated Review</span>
                        <span className="text-[10px] text-zinc-500 font-normal">Appends to Customer Feedback</span>
                      </h3>

                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs text-zinc-400 mb-1 font-medium">Author Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Anna Kowalska"
                            value={simulatedAuthor}
                            onChange={(e) => setSimulatedAuthor(e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs text-zinc-400 mb-1 font-medium">Rating (1-5)</label>
                            <input
                              type="number"
                              min="1"
                              max="5"
                              value={simulatedRating}
                              onChange={(e) => setSimulatedRating(e.target.value)}
                              className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs text-zinc-400 mb-1 font-medium">Review Source</label>
                            <select
                              value={simulatedSource}
                              onChange={(e) => setSimulatedSource(e.target.value)}
                              className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
                            >
                              <option value="Google">Google</option>
                              <option value="Booksy">Booksy</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs text-zinc-400 mb-1 font-medium">Review Text</label>
                          <textarea
                            placeholder="Type simulated feedback details here..."
                            rows="3"
                            value={simulatedText}
                            onChange={(e) => setSimulatedText(e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none resize-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 flex justify-end gap-3 border-t border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="px-4 py-2 rounded-lg text-sm bg-zinc-850 hover:bg-zinc-800 border border-zinc-800 transition-colors"
                        disabled={saving}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-lg text-sm bg-pink-600 hover:bg-pink-500 font-semibold text-white transition-colors flex items-center gap-2"
                        disabled={saving}
                      >
                        {saving ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            Saving...
                          </>
                        ) : 'Save Updates'}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                /* DETAIL VIEW MODE */
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Left Column: Info & Services list */}
                  <div className="space-y-6">
                    {/* General info details */}
                    <div className="bg-zinc-900/30 border border-zinc-850 p-4 rounded-xl space-y-3">
                      <h3 className="text-xs font-semibold text-zinc-400 tracking-wider uppercase">Contact & Information</h3>
                      
                      <div className="grid grid-cols-2 gap-4 text-sm mt-2">
                        <div>
                          <span className="text-xs text-zinc-500 block">Phone</span>
                          <span className="font-medium text-zinc-200">{salon.phone || 'Not available'}</span>
                        </div>
                        <div>
                          <span className="text-xs text-zinc-500 block">Price Range</span>
                          <span className="font-semibold text-pink-400">{salon.price_range || '$$'}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-xs text-zinc-500 block">Website</span>
                          {salon.website ? (
                            <a
                              href={salon.website.startsWith('http') ? salon.website : `https://${salon.website}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-pink-500 hover:underline break-all"
                            >
                              {salon.website}
                            </a>
                          ) : (
                            <span className="text-zinc-500">Not available</span>
                          )}
                        </div>
                      </div>

                      {salon.website && salon.website.toLowerCase().includes('booksy.com') && (
                        <div className="pt-3 border-t border-zinc-800 mt-3">
                          <a
                            href={salon.website.startsWith('http') ? salon.website : `https://${salon.website}`}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full text-center py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 shadow-lg shadow-teal-950/20"
                          >
                            <BooksyIcon /> Book Appointment on Booksy
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Services table */}
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-300 mb-3 flex items-center justify-between">
                        <span>Services & Pricing</span>
                        <span className="text-xs text-zinc-500 font-normal">{salon.services?.length || 0} treatments available</span>
                      </h3>

                      <div className="border border-zinc-850 rounded-xl overflow-hidden max-h-[300px] overflow-y-auto bg-zinc-900/10">
                        {salon.services && salon.services.length > 0 ? (
                          <table className="w-full border-collapse text-left text-sm">
                            <thead>
                              <tr className="bg-zinc-900 border-b border-zinc-850 text-xs text-zinc-400 font-semibold">
                                <th className="p-3">Service Name</th>
                                <th className="p-3 text-right">Price</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-850">
                              {salon.services.map((service) => (
                                <tr key={service.id} className="hover:bg-zinc-900/30 transition-colors">
                                  <td className="p-3 font-medium text-zinc-300">{service.name}</td>
                                  <td className="p-3 text-right text-zinc-100 font-semibold">{service.price.toFixed(0)} PLN</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <div className="p-8 text-center text-zinc-500">
                            No service details found.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Customer Feedback Hub */}
                  <div className="flex flex-col max-h-[500px]">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold text-zinc-300 flex items-center gap-2">
                        <span>Customer Feedback Hub</span>
                        <span className="bg-zinc-800 text-zinc-400 text-xs px-2 py-0.5 rounded-full font-normal">
                          {salon.reviews?.length || 0} Reviews
                        </span>
                      </h3>
                      
                      <div className="flex items-center gap-1.5 text-sm">
                        <span className="text-amber-400 font-bold">⭐ {salon.rating ? salon.rating.toFixed(1) : 'N/A'}</span>
                        <span className="text-zinc-500">({salon.reviews_count} total)</span>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-1 border border-zinc-850 rounded-xl p-3 bg-zinc-900/10">
                      {salon.reviews && salon.reviews.length > 0 ? (
                        salon.reviews.map((review, idx) => (
                          <div key={idx} className="bg-zinc-900/30 border border-zinc-850/50 p-4 rounded-xl space-y-2 hover:border-zinc-800 transition-colors">
                            {/* Author & Rating info */}
                            <div className="flex items-start justify-between">
                              <div>
                                <span className="font-semibold text-sm text-zinc-200 block">{review.author}</span>
                                <span className="text-[10px] text-zinc-500">{review.timestamp}</span>
                              </div>

                              <div className="flex flex-col items-end gap-1">
                                {/* Rating Stars */}
                                <div className="flex items-center text-amber-400 text-xs">
                                  {Array.from({ length: 5 }).map((_, starIdx) => (
                                    <span key={starIdx}>
                                      {starIdx < Math.round(review.rating) ? '★' : '☆'}
                                    </span>
                                  ))}
                                  <span className="ml-1 text-[11px] text-zinc-400 font-medium">{review.rating}</span>
                                </div>

                                {/* Source badge */}
                                <div className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                  review.source === 'Booksy'
                                    ? 'bg-teal-500/10 border-teal-500/20 text-teal-400'
                                    : 'bg-white/5 border-white/10 text-zinc-300'
                                }`}>
                                  {review.source === 'Booksy' ? <BooksyIcon /> : <GoogleIcon />}
                                  {review.source}
                                </div>
                              </div>
                            </div>

                            {/* Review Content */}
                            <p className="text-xs text-zinc-400 leading-relaxed italic">
                              "{review.text}"
                            </p>
                          </div>
                        ))
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full py-16 text-center text-zinc-500">
                          <svg className="w-8 h-8 text-zinc-600 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                          </svg>
                          <span className="text-xs">No feedback matches yet.</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
