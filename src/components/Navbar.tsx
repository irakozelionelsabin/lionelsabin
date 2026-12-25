import React, { useState, useEffect, useRef } from 'react';
import { usePortfolio } from '../context/PortfolioContext';
import { uploadImagePermanently } from '../firebase/cloudImageUpload';
import { 
  Home, 
  User, 
  Cpu, 
  Mail, 
  Send, 
  Camera,
  Check,
  Loader2,
  Sliders
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { profile, headerTabs, openAdminSafely, isAdminAuthenticated, updateProfile } = usePortfolio();
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);

      const sections = ['home', 'aboutme', 'myskills', 'contact'];
      for (const section of sections) {
        const el = document.getElementById(section);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 250 && rect.bottom >= 250) {
            setActiveSection(section);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      setIsUploadingPhoto(true);
      const uploaded = await uploadImagePermanently(file);
      updateProfile({ profilePhoto: uploaded.downloadURL });
      setUploadSuccess(true);
      setTimeout(() => setUploadSuccess(false), 2600);
    } catch (err) {
      console.error('Quick profile photo upload error:', err);
      setUploadError('Photo upload failed. Please try again in Admin Panel.');
      setTimeout(() => setUploadError(null), 4000);
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const tabIcons: Record<string, React.ComponentType<{ className?: string }>> = {
    home: Home,
    aboutme: User,
    myskills: Cpu,
    contact: Mail,
  };

  const portalLinks = headerTabs.map((tab) => ({
    id: tab.id,
    name: tab.title || tab.defaultTitle,
    short: (tab.title || tab.defaultTitle).split(' ')[0],
    href: tab.href,
    icon: tabIcons[tab.id] || Home,
    image: tab.image,
    imagePosition: tab.imagePosition || 'center',
    imageZoom: tab.imageZoom || 100,
    imageOpacity: tab.imageOpacity || 55,
    showImageAs: tab.showImageAs || 'background',
  }));

  const handleScrollTo = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      {/* Hidden Quick Profile Photo Upload Input for Authenticated Admin */}
      {isAdminAuthenticated && (
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handleQuickPhotoUpload}
          className="hidden"
          aria-label="Upload admin profile picture"
        />
      )}

      {/* Brief upload error toast */}
      {uploadError && (
        <div
          role="alert"
          className="fixed top-20 right-4 z-50 px-3.5 py-2 rounded-xl bg-rose-950/90 border border-rose-500/50 text-rose-200 text-xs font-mono shadow-lg backdrop-blur-md"
        >
          {uploadError}
        </div>
      )}

      {/* Top Main Navbar Header */}
      <header 
        id="main-navbar-header"
        className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
          scrolled 
            ? 'py-2 sm:py-2.5 bg-[#03091e]/50 backdrop-blur-2xl border-b border-white/25 shadow-[0_10px_35px_rgba(0,10,35,0.6),inset_0_1px_2px_rgba(255,255,255,0.4)]' 
            : 'py-3 sm:py-4 bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            
            {/* Brand Identity / Logo Tab */}
            <a
              id="nav-logo-link"
              href="#home"
              onClick={(e) => handleScrollTo(e, '#home')}
              className="group flex items-center gap-2.5 sm:gap-3 cursor-pointer"
            >
              {profile.logoImage ? (
                /* Pure independent logo image without any box, frame, or border */
                <img
                  src={profile.logoImage}
                  alt={profile.fullName || 'Logo'}
                  className="h-8 sm:h-9 md:h-10 w-auto max-w-[120px] object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-[0_0_12px_rgba(0,229,255,0.6)]"
                />
              ) : (
                <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-cyan-400 via-blue-500 to-pink-500 p-[1.5px] shadow-[0_0_20px_rgba(0,229,255,0.7)] group-hover:scale-105 transition-transform duration-300">
                  <div className="w-full h-full bg-[#040c26]/90 rounded-[10px] flex items-center justify-center border border-white/40">
                    <span className="font-orbitron font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-pink-400 text-xs">
                      {profile.logoText || 'ILS'}
                    </span>
                  </div>
                </div>
              )}
              <div className="flex flex-col">
                <span className="font-orbitron font-bold text-xs sm:text-base text-white tracking-wider group-hover:text-cyan-300 transition-colors drop-shadow-[0_1px_8px_rgba(0,229,255,0.6)]">
                  {profile.fullName || 'IRAKOZE Lionel Sabin'}
                </span>
                <span className="text-[9px] sm:text-[10px] font-mono text-cyan-300 font-semibold -mt-0.5 flex items-center gap-1">
                  <span>Rwanda 🇷🇼</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00ff88] animate-pulse"></span>
                </span>
              </div>
            </a>

            {/* Desktop 4 Portals Navigation Panel - Individual Shiny Mirror Tabs */}
            <nav 
              id="four-main-portals-nav"
              className="hidden md:flex items-center gap-2.5 p-1.5 rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-[0_8px_30px_rgba(0,10,35,0.5),inset_0_1px_3px_rgba(255,255,255,0.6)]"
            >
              {portalLinks.map((portal) => {
                const isActive = activeSection === portal.id;
                const Icon = portal.icon;
                const hasImage = Boolean(portal.image);

                return (
                  <a
                    key={portal.id}
                    id={`portal-tab-${portal.id}`}
                    href={portal.href}
                    onClick={(e) => handleScrollTo(e, portal.href)}
                    className={`relative flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-orbitron font-bold tracking-wider transition-all duration-300 cursor-pointer overflow-hidden ${
                      isActive
                        ? 'text-white border border-white/80 shadow-[0_0_20px_rgba(0,229,255,0.8),inset_0_1px_2px_rgba(255,255,255,0.9)] scale-105'
                        : 'text-slate-100 bg-white/5 hover:bg-white/15 border border-white/20 hover:border-cyan-300/60 hover:text-cyan-200 hover:shadow-[0_0_15px_rgba(0,229,255,0.4)]'
                    }`}
                    style={{
                      background: hasImage && portal.showImageAs !== 'avatar'
                        ? undefined
                        : isActive
                        ? 'linear-gradient(to right, rgba(6,182,212,0.85), rgba(37,99,235,0.85), rgba(236,72,153,0.85))'
                        : undefined
                    }}
                  >
                    {/* Background Custom Image if provided */}
                    {hasImage && portal.showImageAs !== 'avatar' && (
                      <>
                        <img
                          src={portal.image}
                          alt={portal.name}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300"
                          style={{
                            objectPosition: portal.imagePosition,
                            transform: `scale(${portal.imageZoom / 100})`,
                            opacity: portal.imageOpacity / 100,
                          }}
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/50 via-slate-900/30 to-black/50 pointer-events-none" />
                      </>
                    )}

                    {/* Mini avatar badge inside tab if selected */}
                    {hasImage && (portal.showImageAs === 'avatar' || portal.showImageAs === 'both') && (
                      <img
                        src={portal.image}
                        alt={portal.name}
                        className="relative z-10 w-4 h-4 rounded-full object-cover border border-cyan-300 shadow-[0_0_6px_rgba(0,229,255,0.8)]"
                        style={{ objectPosition: portal.imagePosition }}
                        referrerPolicy="no-referrer"
                      />
                    )}

                    <Icon className={`relative z-10 w-3.5 h-3.5 ${isActive ? 'text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.9)]' : 'text-cyan-300'}`} />
                    <span className="relative z-10">{portal.name}</span>
                    {isActive && (
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-1 rounded-full bg-cyan-300 shadow-[0_0_8px_rgba(0,229,255,1)] z-20"></span>
                    )}
                  </a>
                );
              })}
            </nav>

            {/* Right Action: Profile Picture (Admin Quick-Upload Enabled) & Hire Me CTA */}
            <div className="flex items-center gap-2 sm:gap-3">
              
              {/* Profile Picture */}
              <div 
                id="header-profile-avatar-display"
                className="relative group flex items-center p-0.5 rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-pink-500 shadow-[0_0_15px_rgba(0,229,255,0.4)] shrink-0"
                title={isAdminAuthenticated ? 'Click to upload new profile picture' : (profile.fullName || 'IRAKOZE Lionel Sabin')}
              >
                <div className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden bg-[#040c26] border border-black/40">
                  {profile.profilePhoto ? (
                    <img 
                      src={profile.profilePhoto} 
                      alt={profile.fullName || 'IRAKOZE Lionel Sabin'}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-cyan-300">
                      <User className="w-4 h-4" />
                    </div>
                  )}

                  {/* Admin Quick-Upload Hover Overlay */}
                  {isAdminAuthenticated && (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={isUploadingPhoto}
                      aria-label="Upload profile picture"
                      className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                    >
                      {isUploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
                      ) : uploadSuccess ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-white" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Hire Me CTA Button */}
              <a
                id="nav-hire-me-btn"
                href="#contact"
                onClick={(e) => handleScrollTo(e, '#contact')}
                className="flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-[11px] sm:text-xs font-orbitron font-extrabold text-white bg-gradient-to-r from-cyan-400 via-blue-500 to-pink-500 hover:from-cyan-300 hover:to-pink-400 border border-white/70 shadow-[0_0_20px_rgba(0,229,255,0.7)] hover:scale-105 transition-all cursor-pointer"
              >
                <Send className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Hire Me</span>
              </a>
            </div>

          </div>
        </div>
      </header>

      {/* ======================================================== */}
      {/* FLOATING VERTICAL MIRROR ICON BAR (DESKTOP & MOBILE)     */}
      {/* Supports custom images per icon via Admin Nav Header Tabs */}
      {/* ======================================================== */}
      <nav 
        id="mobile-side-mirror-portals"
        aria-label="Vertical portal navigation"
        className="fixed right-2 sm:right-3 lg:right-4 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-2 p-1.5 rounded-2xl bg-[#040c26]/55 backdrop-blur-2xl border border-white/35 shadow-[0_12px_36px_rgba(0,10,35,0.85),0_0_24px_rgba(0,217,255,0.2),inset_0_1px_2px_rgba(255,255,255,0.55)]"
      >
        {portalLinks.map((portal) => {
          const isActive = activeSection === portal.id;
          const Icon = portal.icon;
          const hasImage = Boolean(portal.image);
          const showBgImage = hasImage && portal.showImageAs !== 'avatar';
          const showAvatarImage = hasImage && (portal.showImageAs === 'avatar' || portal.showImageAs === 'both');

          return (
            <a
              key={portal.id}
              id={`mobile-side-portal-${portal.id}`}
              href={portal.href}
              onClick={(e) => handleScrollTo(e, portal.href)}
              className={`relative group flex flex-col items-center justify-center w-11 h-11 md:w-12 md:h-12 rounded-xl transition-all duration-300 cursor-pointer ${
                isActive
                  ? 'text-white border-2 border-white shadow-[0_0_20px_rgba(0,217,255,0.9),inset_0_1px_2px_rgba(255,255,255,0.9)] scale-105'
                  : 'bg-white/10 hover:bg-white/20 text-slate-100 border border-white/25 hover:border-cyan-300 shadow-[inset_0_1px_2px_rgba(255,255,255,0.35)]'
              }`}
              style={{
                background: showBgImage
                  ? undefined
                  : isActive
                  ? 'linear-gradient(to top right, rgba(0,217,255,0.9), rgba(22,139,255,0.9), rgba(147,51,255,0.9), rgba(236,0,255,0.9))'
                  : undefined
              }}
              title={portal.name}
            >
              {/* Clipped inner layer for background photo & specular highlight */}
              <div className="absolute inset-0 rounded-[10px] overflow-hidden pointer-events-none">
                {showBgImage && (
                  <>
                    <img
                      src={portal.image}
                      alt={portal.name}
                      className="w-full h-full object-cover"
                      style={{
                        objectPosition: portal.imagePosition,
                        transform: `scale(${portal.imageZoom / 100})`,
                        opacity: (portal.imageOpacity / 100) * 0.85,
                      }}
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-black/40" />
                  </>
                )}
                <div className="absolute top-0 left-1 right-1 h-0.5 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
              </div>

              {/* Icon or uploaded avatar image */}
              {showAvatarImage ? (
                <img
                  src={portal.image}
                  alt={portal.name}
                  className="relative z-10 w-5 h-5 rounded-full object-cover border border-cyan-300 shadow-[0_0_8px_rgba(0,217,255,0.85)]"
                  style={{ objectPosition: portal.imagePosition }}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Icon className={`relative z-10 w-4 h-4 md:w-[18px] md:h-[18px] ${isActive ? 'text-white drop-shadow-[0_0_6px_rgba(255,255,255,1)]' : 'text-cyan-300'}`} />
              )}

              <span className="relative z-10 text-[8px] font-orbitron font-bold mt-0.5 tracking-tight truncate max-w-[38px]">
                {portal.short}
              </span>

              {/* Desktop Hover Slide-Out Label */}
              <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all duration-200 absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[#050d26]/95 border border-cyan-400/40 text-cyan-200 text-[10px] font-orbitron font-semibold whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
                {portal.name}
              </span>

              {/* Active Indicator Pip */}
              {isActive && (
                <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1.5 h-3.5 rounded-r-full bg-cyan-300 shadow-[0_0_10px_rgba(0,217,255,1)] z-20"></span>
              )}
            </a>
          );
        })}

        {/* Subtle divider */}
        <div className="w-7 h-px bg-white/20 my-0.5" aria-hidden="true" />

        {/* Admin Quick Profile Picture Upload (visible when signed in as Admin) */}
        {isAdminAuthenticated && (
          <button
            type="button"
            id="side-bar-admin-upload-photo"
            onClick={() => photoInputRef.current?.click()}
            disabled={isUploadingPhoto}
            title="Upload Profile Picture"
            aria-label="Upload Profile Picture"
            className="relative group flex flex-col items-center justify-center w-11 h-10 md:w-12 md:h-10 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/45 hover:border-cyan-300 text-cyan-200 transition-all cursor-pointer"
          >
            {isUploadingPhoto ? (
              <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
            ) : uploadSuccess ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span className="text-[7px] font-mono font-bold mt-0.5 uppercase">Photo</span>
            <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all duration-200 absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[#050d26]/95 border border-cyan-400/40 text-cyan-200 text-[10px] font-orbitron font-semibold whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
              Upload Profile Photo
            </span>
          </button>
        )}

        {/* Admin Customize Icons & Upload Pictures Button */}
        <button
          type="button"
          id="side-bar-admin-customize-icons"
          onClick={() => openAdminSafely('header-tabs')}
          title={isAdminAuthenticated ? 'Customize bar icons & upload pictures' : 'Admin login to edit icons & pictures'}
          aria-label={isAdminAuthenticated ? 'Customize bar icons and upload pictures' : 'Admin login'}
          className="relative group flex flex-col items-center justify-center w-11 h-10 md:w-12 md:h-10 rounded-xl bg-white/5 hover:bg-purple-500/25 border border-white/25 hover:border-purple-400/70 text-slate-200 hover:text-cyan-200 transition-all cursor-pointer"
        >
          <Sliders className="w-4 h-4 text-cyan-300" />
          <span className="text-[7px] font-mono font-bold mt-0.5 uppercase">
            {isAdminAuthenticated ? 'Edit' : 'Admin'}
          </span>
          <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all duration-200 absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[#050d26]/95 border border-purple-400/40 text-cyan-200 text-[10px] font-orbitron font-semibold whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
            {isAdminAuthenticated ? 'Upload Icon Pictures' : 'Admin Portal'}
          </span>
        </button>
      </nav>
    </>
  );
};
