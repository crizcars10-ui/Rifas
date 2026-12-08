/* RIFAS — Theme Bundles v2
 * Paquetes de identidad completos e independientes.
 * Referencias de investigación: patrones de layout, tipografía, motion e iconografía.
 * Implementaciones originales; no se incorporan assets propietarios de terceros.
 */
(function (global) {
  'use strict';

  const deepMerge = (base, patch) => {
    const out = {...(base || {})};
    Object.entries(patch || {}).forEach(([key, value]) => {
      out[key] = value && typeof value === 'object' && !Array.isArray(value)
        ? deepMerge(out[key] && typeof out[key] === 'object' ? out[key] : {}, value)
        : value;
    });
    return out;
  };

  const make = (id, label, p) => ({
    version: 2,
    id,
    label,
    description: p.description,
    palette: {
      primary: p.primary, secondary: p.secondary, accent: p.accent || p.secondary,
      background: p.background, backgroundAlt: p.backgroundAlt,
      surface: p.surface, surfaceRaised: p.surfaceRaised,
      text: p.text || '#f8fafc', muted: p.muted || '#94a3b8',
      border: p.border, focus: p.primary
    },
    typography: {
      display: p.display, interface: p.interface, mono: 'JetBrains Mono',
      scale: p.scale || 'balanced', weight: p.weight || 'strong',
      tracking: p.tracking || 'normal', lineHeight: p.lineHeight || '1.45'
    },
    layout: {
      adminShell: p.adminShell, adminDashboard: p.adminDashboard,
      publicLanding: p.publicLanding, publicRaffle: p.publicRaffle,
      density: p.density || 'comfortable', contentWidth: p.contentWidth || 'wide',
      navigation: p.navigation || 'segmented'
    },
    components: {
      surface: p.surfaceStyle, buttons: p.buttonStyle || 'gradient',
      cards: p.cardStyle || 'layered', forms: p.formStyle || 'soft',
      tables: p.tableStyle || 'clean', charts: p.chartStyle || 'minimal',
      radius: p.radius, border: p.border, shadow: p.shadow
    },
    motion: {
      preset: p.motion, speed: p.speed || 'normal',
      easing: p.easing || 'standard', entrance: p.entrance || 'fade-up',
      ambient: p.ambient !== false, reducedMotionSafe: true
    },
    audio: {profile: p.sound, enabled: p.sound !== 'off', volume: p.volume ?? 0.18},
    haptics: {enabled: p.haptics !== false, strength: p.haptic || 'soft', pattern: p.hapticPattern || 'light'},
    icons: {pack: p.icons || 'lucide', style: p.iconStyle || 'outline', stroke: p.iconStroke || 1.8},
    effects: {
      animatedBackground: p.ambient !== false, backgroundStyle: p.backgroundStyle || 'ambient',
      particles: p.particles || 'low', cursor: p.cursor !== false,
      marquee: p.marquee || false, customBackground: null
    }
  });

  const bundles = [
    make('linear','Linear / Product Studio',{description:'Precisión SaaS, jerarquía clara y navegación compacta.',primary:'#8b9cff',secondary:'#b6c5ff',background:'#0b1020',backgroundAlt:'#111a2e',surface:'#151f34',surfaceRaised:'#1b2942',border:'rgba(148,163,184,.18)',display:'Inter',interface:'Inter',scale:'compact',adminShell:'sidebar',adminDashboard:'linear',publicLanding:'product',publicRaffle:'grid',surfaceStyle:'minimal',buttonStyle:'solid',cardStyle:'flat',formStyle:'precision',tableStyle:'dense',chartStyle:'line',motion:'subtle',speed:'fast',sound:'soft',haptic:'soft',icons:'lucide',iconStyle:'outline',radius:'12px',shadow:'0 18px 48px rgba(0,0,0,.18)',density:'compact',contentWidth:'wide'}),
    make('forge','Forge / Industrial Tech',{description:'Contraste industrial, geometría contundente y datos visibles.',primary:'#f97316',secondary:'#fbbf24',background:'#100d0b',backgroundAlt:'#1c1712',surface:'#241c16',surfaceRaised:'#30251c',border:'rgba(249,115,22,.3)',display:'Space Grotesk',interface:'Inter',scale:'strong',adminShell:'topbar',adminDashboard:'industrial',publicLanding:'bold',publicRaffle:'poster',surfaceStyle:'neo',buttonStyle:'solid',cardStyle:'outlined',formStyle:'industrial',tableStyle:'ruled',chartStyle:'bar',motion:'cinematic',speed:'normal',sound:'tactile',haptic:'medium',icons:'tabler',iconStyle:'outline',radius:'8px',shadow:'5px 5px 0 rgba(0,0,0,.28)',density:'comfortable',contentWidth:'wide'}),
    make('onda','Onda / Creative Coast',{description:'Composición fluida, gradientes y bloques creativos.',primary:'#38bdf8',secondary:'#a78bfa',background:'#071522',backgroundAlt:'#10273a',surface:'#123047',surfaceRaised:'#1b4059',border:'rgba(125,211,252,.2)',display:'Plus Jakarta Sans',interface:'Plus Jakarta Sans',scale:'expressive',adminShell:'sidebar-floating',adminDashboard:'bento',publicLanding:'immersive',publicRaffle:'gallery',surfaceStyle:'aurora',buttonStyle:'gradient',cardStyle:'glass',formStyle:'soft',tableStyle:'cards',chartStyle:'area',motion:'cinematic',speed:'normal',sound:'crystal',haptic:'soft',icons:'phosphor',iconStyle:'duotone',radius:'22px',shadow:'0 20px 60px rgba(56,189,248,.12)',density:'comfortable',contentWidth:'wide',marquee:true}),
    make('norrvik','Norrvik / Nordic Architecture',{description:'Minimalismo cálido, editorial y silencioso.',primary:'#c5a880',secondary:'#e8dcc8',background:'#f3f0e9',backgroundAlt:'#e9e4d9',surface:'#fffdf8',surfaceRaised:'#ffffff',text:'#292722',muted:'#706b61',border:'rgba(70,60,45,.15)',display:'Playfair Display',interface:'Manrope',scale:'editorial',adminShell:'sidebar-compact',adminDashboard:'editorial',publicLanding:'editorial',publicRaffle:'catalog',surfaceStyle:'editorial',buttonStyle:'outline',cardStyle:'flat',formStyle:'paper',tableStyle:'editorial',chartStyle:'minimal',motion:'subtle',speed:'slow',sound:'soft',haptic:'soft',icons:'lucide',iconStyle:'outline',radius:'4px',shadow:'0 12px 36px rgba(0,0,0,.08)',density:'comfortable',contentWidth:'wide',cursor:false}),
    make('aerive','Aerive / Luxury Travel',{description:'Lujo contemporáneo, serif refinada y superficies profundas.',primary:'#d6b878',secondary:'#f1e4c8',background:'#100e0b',backgroundAlt:'#1b1711',surface:'#211b13',surfaceRaised:'#30271a',border:'rgba(214,184,120,.25)',display:'Cinzel',interface:'Manrope',scale:'editorial',adminShell:'sidebar-floating',adminDashboard:'luxury',publicLanding:'cinematic',publicRaffle:'showcase',surfaceStyle:'glass',buttonStyle:'outline',cardStyle:'glass',formStyle:'luxury',tableStyle:'minimal',chartStyle:'line',motion:'cinematic',speed:'slow',sound:'crystal',haptic:'soft',icons:'phosphor',iconStyle:'thin',radius:'18px',shadow:'0 24px 70px rgba(0,0,0,.24)',density:'comfortable',contentWidth:'wide'}),
    make('vaultic','Vaultic / Fintech',{description:'Fintech de alto contraste con métricas y estados nítidos.',primary:'#2dd4bf',secondary:'#60a5fa',background:'#050d17',backgroundAlt:'#0b1927',surface:'#102232',surfaceRaised:'#173246',border:'rgba(45,212,191,.24)',display:'Space Grotesk',interface:'Inter',scale:'compact',adminShell:'sidebar',adminDashboard:'fintech',publicLanding:'trust',publicRaffle:'data',surfaceStyle:'oled',buttonStyle:'solid',cardStyle:'elevated',formStyle:'precision',tableStyle:'dense',chartStyle:'line',motion:'subtle',speed:'fast',sound:'tactile',haptic:'medium',icons:'tabler',iconStyle:'outline',radius:'14px',shadow:'0 16px 44px rgba(0,0,0,.3)',density:'compact',contentWidth:'wide'}),
    make('snapmotion','SnapMotion / Motion Lab',{description:'Interfaz cinética, capas cromáticas y transiciones expresivas.',primary:'#f472b6',secondary:'#a78bfa',background:'#100b20',backgroundAlt:'#1d1233',surface:'#24183d',surfaceRaised:'#30204d',border:'rgba(244,114,182,.28)',display:'Syne',interface:'Manrope',scale:'expressive',adminShell:'sidebar-floating',adminDashboard:'motion',publicLanding:'immersive',publicRaffle:'carousel',surfaceStyle:'chrome',buttonStyle:'gradient',cardStyle:'glass',formStyle:'soft',tableStyle:'cards',chartStyle:'area',motion:'playful',speed:'normal',sound:'crystal',haptic:'medium',icons:'solar',iconStyle:'rounded',radius:'20px',shadow:'0 18px 50px rgba(167,139,250,.16)',density:'comfortable',contentWidth:'wide',marquee:true}),
    make('ochre','Ochre / Editorial Warmth',{description:'Editorial cálido, tipografía protagonista y ritmo pausado.',primary:'#b77945',secondary:'#e2b98b',background:'#17120e',backgroundAlt:'#251b14',surface:'#2e2118',surfaceRaised:'#3b2a1d',border:'rgba(120,80,40,.2)',display:'Playfair Display',interface:'DM Sans',scale:'editorial',adminShell:'topbar',adminDashboard:'editorial',publicLanding:'editorial',publicRaffle:'catalog',surfaceStyle:'editorial',buttonStyle:'outline',cardStyle:'flat',formStyle:'paper',tableStyle:'editorial',chartStyle:'minimal',motion:'subtle',speed:'slow',sound:'soft',haptic:'soft',icons:'phosphor',iconStyle:'duotone',radius:'6px',shadow:'0 14px 40px rgba(70,45,20,.10)',density:'comfortable',contentWidth:'wide',cursor:false}),
    make('searchline','Searchline / Precision SaaS',{description:'Sistema funcional de búsqueda, filtros y operación diaria.',primary:'#60a5fa',secondary:'#22d3ee',background:'#081322',backgroundAlt:'#0d2034',surface:'#132a40',surfaceRaised:'#1b3852',border:'rgba(96,165,250,.2)',display:'Inter',interface:'Inter',scale:'compact',adminShell:'sidebar',adminDashboard:'linear',publicLanding:'product',publicRaffle:'grid',surfaceStyle:'minimal',buttonStyle:'solid',cardStyle:'flat',formStyle:'precision',tableStyle:'dense',chartStyle:'line',motion:'subtle',speed:'fast',sound:'tactile',haptic:'soft',icons:'lucide',iconStyle:'outline',radius:'10px',shadow:'0 12px 36px rgba(0,0,0,.18)',density:'compact',contentWidth:'wide'}),
    make('social-brand','Social Brand / Pop Creative',{description:'Identidad vibrante, módulos sociales y acciones destacadas.',primary:'#fb7185',secondary:'#fbbf24',background:'#1b0b16',backgroundAlt:'#2b1022',surface:'#35152b',surfaceRaised:'#451b36',border:'rgba(251,113,133,.34)',display:'Bungee',interface:'Outfit',scale:'expressive',adminShell:'topbar',adminDashboard:'bento',publicLanding:'playful',publicRaffle:'cards',surfaceStyle:'neo',buttonStyle:'solid',cardStyle:'outlined',formStyle:'playful',tableStyle:'cards',chartStyle:'bar',motion:'playful',speed:'fast',sound:'crystal',haptic:'medium',icons:'solar',iconStyle:'rounded',radius:'16px',shadow:'6px 6px 0 rgba(0,0,0,.2)',density:'comfortable',contentWidth:'wide',marquee:true}),
    make('alder','Alder / Medical Clarity',{description:'Claridad clínica, lectura accesible y estados sobrios.',primary:'#14b8a6',secondary:'#38bdf8',background:'#f1f8f7',backgroundAlt:'#e4f1ef',surface:'#ffffff',surfaceRaised:'#f8fffe',text:'#183331',muted:'#607a77',border:'rgba(20,184,166,.18)',display:'Plus Jakarta Sans',interface:'Inter',scale:'balanced',adminShell:'sidebar-compact',adminDashboard:'clinical',publicLanding:'trust',publicRaffle:'catalog',surfaceStyle:'minimal',buttonStyle:'solid',cardStyle:'flat',formStyle:'clinical',tableStyle:'clean',chartStyle:'line',motion:'subtle',speed:'normal',sound:'soft',haptic:'soft',icons:'lucide',iconStyle:'outline',radius:'16px',shadow:'0 12px 34px rgba(15,118,110,.08)',density:'comfortable',contentWidth:'wide',cursor:false}),
    make('rootline','Rootline / Eco Organic',{description:'Formas orgánicas, calma visual y tonos naturales.',primary:'#84a98c',secondary:'#d6c6a5',background:'#101a15',backgroundAlt:'#1a2a20',surface:'#203329',surfaceRaised:'#2b4033',border:'rgba(132,169,140,.24)',display:'Outfit',interface:'Manrope',scale:'relaxed',adminShell:'sidebar-floating',adminDashboard:'organic',publicLanding:'organic',publicRaffle:'cards',surfaceStyle:'soft',buttonStyle:'soft',cardStyle:'elevated',formStyle:'soft',tableStyle:'clean',chartStyle:'area',motion:'subtle',speed:'slow',sound:'soft',haptic:'soft',icons:'phosphor',iconStyle:'rounded',radius:'24px',shadow:'0 18px 45px rgba(20,60,40,.12)',density:'relaxed',contentWidth:'wide',cursor:false}),
    make('cosmic','CosmicLens / Deep Space',{description:'Espacio profundo, capas inmersivas y acentos luminosos.',primary:'#8b5cf6',secondary:'#22d3ee',background:'#070516',backgroundAlt:'#110b2a',surface:'#1b1439',surfaceRaised:'#271c4d',border:'rgba(139,92,246,.3)',display:'Orbitron',interface:'Space Grotesk',scale:'expressive',adminShell:'sidebar',adminDashboard:'immersive',publicLanding:'immersive',publicRaffle:'showcase',surfaceStyle:'aurora',buttonStyle:'gradient',cardStyle:'glass',formStyle:'glass',tableStyle:'cards',chartStyle:'area',motion:'cinematic',speed:'normal',sound:'crystal',haptic:'medium',icons:'solar',iconStyle:'duotone',radius:'18px',shadow:'0 24px 70px rgba(76,29,149,.24)',density:'comfortable',contentWidth:'wide',marquee:true}),
    make('atelier','Atelier / Portfolio Gallery',{description:'Galería editorial con composición de exposición.',primary:'#e7b7a5',secondary:'#d7c5b8',background:'#f6f1ed',backgroundAlt:'#eee5df',surface:'#fffaf7',surfaceRaised:'#ffffff',text:'#2b2522',muted:'#746b65',border:'rgba(120,90,80,.18)',display:'Playfair Display',interface:'Manrope',scale:'editorial',adminShell:'topbar',adminDashboard:'gallery',publicLanding:'portfolio',publicRaffle:'gallery',surfaceStyle:'editorial',buttonStyle:'outline',cardStyle:'flat',formStyle:'paper',tableStyle:'editorial',chartStyle:'minimal',motion:'subtle',speed:'slow',sound:'soft',haptic:'soft',icons:'phosphor',iconStyle:'thin',radius:'2px',shadow:'0 10px 30px rgba(50,30,20,.08)',density:'relaxed',contentWidth:'wide',cursor:false}),
    make('console','Console / Developer Dark',{description:'Densidad técnica, navegación por herramientas y datos precisos.',primary:'#a3e635',secondary:'#38bdf8',background:'#03070b',backgroundAlt:'#0a1118',surface:'#101a22',surfaceRaised:'#17232d',border:'rgba(163,230,53,.2)',display:'Space Grotesk',interface:'Space Grotesk',scale:'compact',adminShell:'command',adminDashboard:'console',publicLanding:'utility',publicRaffle:'data',surfaceStyle:'oled',buttonStyle:'outline',cardStyle:'flat',formStyle:'terminal',tableStyle:'dense',chartStyle:'line',motion:'off',speed:'fast',sound:'tactile',haptic:'soft',icons:'tabler',iconStyle:'outline',radius:'8px',shadow:'0 14px 36px rgba(0,0,0,.32)',density:'compact',contentWidth:'wide',cursor:false,ambient:false}),
    make('metric','Metric / Data Dashboard',{description:'Dashboard analítico con composición modular y gráficos legibles.',primary:'#818cf8',secondary:'#34d399',background:'#0a1020',backgroundAlt:'#111a30',surface:'#17233b',surfaceRaised:'#202f4c',border:'rgba(129,140,248,.22)',display:'Inter',interface:'Inter',scale:'compact',adminShell:'sidebar',adminDashboard:'bento',publicLanding:'product',publicRaffle:'grid',surfaceStyle:'bento',buttonStyle:'solid',cardStyle:'elevated',formStyle:'precision',tableStyle:'dense',chartStyle:'area',motion:'subtle',speed:'fast',sound:'tactile',haptic:'soft',icons:'lucide',iconStyle:'outline',radius:'14px',shadow:'0 16px 42px rgba(0,0,0,.2)',density:'compact',contentWidth:'wide'}),
    make('voyager','Voyager / Travel Journal',{description:'Narrativa visual de viaje, fotografía y navegación por capítulos.',primary:'#f59e0b',secondary:'#38bdf8',background:'#0d1420',backgroundAlt:'#18283a',surface:'#1e3043',surfaceRaised:'#2b4054',border:'rgba(245,158,11,.22)',display:'Outfit',interface:'Plus Jakarta Sans',scale:'expressive',adminShell:'sidebar-floating',adminDashboard:'editorial',publicLanding:'immersive',publicRaffle:'showcase',surfaceStyle:'glass',buttonStyle:'gradient',cardStyle:'glass',formStyle:'soft',tableStyle:'cards',chartStyle:'area',motion:'cinematic',speed:'normal',sound:'crystal',haptic:'soft',icons:'phosphor',iconStyle:'duotone',radius:'20px',shadow:'0 20px 55px rgba(0,0,0,.2)',density:'comfortable',contentWidth:'wide'}),
    make('apple','Apple / Sistema claro',{description:'Lienzo claro, vidrio suave, botones en pastilla y tipografía de sistema.',primary:'#0071e3',secondary:'#64d2ff',background:'#f5f5f7',backgroundAlt:'#ffffff',surface:'rgba(255,255,255,.88)',surfaceRaised:'#ffffff',text:'#1d1d1f',muted:'#6e6e73',border:'rgba(0,0,0,.08)',display:'Inter',interface:'Inter',scale:'balanced',weight:'regular',tracking:'tight',lineHeight:'1.45',adminShell:'sidebar-compact',adminDashboard:'calm',publicLanding:'product',publicRaffle:'catalog',density:'comfortable',contentWidth:'narrow',navigation:'segmented',surfaceStyle:'minimal',buttonStyle:'soft',cardStyle:'flat',formStyle:'precision',tableStyle:'clean',chartStyle:'minimal',motion:'subtle',speed:'fast',easing:'standard',entrance:'fade',ambient:false,sound:'soft',volume:0.12,haptic:'soft',hapticPattern:'light',icons:'lucide',iconStyle:'outline',iconStroke:1.75,radius:'22px',shadow:'0 10px 30px rgba(0,0,0,.06)',backgroundStyle:'solid',particles:'off',cursor:false,marquee:false}),
    make('marlow','Marlow / Wellness Calm',{description:'Bienestar sereno, lectura cómoda y transiciones discretas.',primary:'#a3b18a',secondary:'#e9c46a',background:'#101713',backgroundAlt:'#1a251e',surface:'#223027',surfaceRaised:'#2d3b31',border:'rgba(163,177,138,.25)',display:'Plus Jakarta Sans',interface:'Manrope',scale:'relaxed',adminShell:'sidebar-compact',adminDashboard:'calm',publicLanding:'calm',publicRaffle:'cards',surfaceStyle:'soft',buttonStyle:'soft',cardStyle:'elevated',formStyle:'soft',tableStyle:'clean',chartStyle:'minimal',motion:'subtle',speed:'slow',sound:'soft',haptic:'soft',icons:'lucide',iconStyle:'rounded',radius:'22px',shadow:'0 16px 40px rgba(50,70,40,.10)',density:'relaxed',contentWidth:'wide',cursor:false})
  ];

  const catalog = Object.fromEntries(bundles.map(bundle => [bundle.id, bundle]));
  const FONT_KEYS = {'Inter':'inter','Plus Jakarta Sans':'jakarta','Playfair Display':'playfair','Space Grotesk':'space','Cinzel':'cinzel','Syne':'syne','Bungee':'bungee','Outfit':'outfit','Orbitron':'orbitron','DM Sans':'dm-sans','Manrope':'manrope','JetBrains Mono':'mono'};
  const FONT_FAMILIES = {inter:'Inter',jakarta:'Plus Jakarta Sans',playfair:'Playfair Display',space:'Space Grotesk',cinzel:'Cinzel',syne:'Syne',bungee:'Bungee',outfit:'Outfit',orbitron:'Orbitron','dm-sans':'DM Sans',manrope:'Manrope',bebas:'Bebas Neue',anton:'Anton'};
  Object.values(catalog).forEach(bundle => Object.assign(bundle, {
    label: bundle.label,
    primary_color: bundle.palette.primary,
    secondary_color: bundle.palette.secondary,
    font_preset: FONT_KEYS[bundle.typography.interface] || 'manrope',
    visual_style: bundle.components.surface,
    motion_preset: bundle.motion.preset,
    sound_profile: bundle.audio.profile,
    sound_fx: bundle.audio.enabled,
    sound_volume: bundle.audio.volume,
    vibration_fx: bundle.haptics.enabled,
    haptic_strength: bundle.haptics.strength,
    animated_bg: bundle.effects.animatedBackground,
    cursor_fx: bundle.effects.cursor,
    marquee_fx: bundle.effects.marquee,
    background_style: bundle.effects.backgroundStyle,
    particle_density: bundle.effects.particles,
    theme_radius: bundle.components.radius,
    theme_border: bundle.components.border,
    theme_shadow: bundle.components.shadow,
    admin_layout: bundle.layout.adminDashboard,
    admin_shell: bundle.layout.adminShell,
    public_layout: bundle.layout.publicLanding,
    public_raffle_layout: bundle.layout.publicRaffle,
    icon_pack: bundle.icons.pack,
    icon_style: bundle.icons.style,
    type_scale: bundle.typography.scale,
    dashboard_density: bundle.layout.density,
    navigation_style: bundle.layout.navigation,
    button_style: bundle.components.buttons,
    card_style: bundle.components.cards,
    table_style: bundle.components.tables,
    chart_style: bundle.components.charts
  }));
  const legacyKeys = [
    'visual_style','font_preset','motion_preset','sound_profile','sound_fx','vibration_fx',
    'animated_bg','cursor_fx','marquee_fx','primary_color','secondary_color','custom_bg_url',
    'sound_volume','haptic_strength','particle_density','transition_speed','button_style',
    'card_style','background_style','admin_layout','public_layout','icon_pack','icon_style',
    'type_scale','dashboard_density','navigation_style'
  ];

  function normalizeProfilePatch(profile) {
    const p = profile && typeof profile === 'object' ? {...profile} : {};
    const map = {
      primary_color:['palette','primary'], secondary_color:['palette','secondary'],
      font_preset:['typography','interface'], font_display:['typography','display'], font_interface:['typography','interface'], visual_style:['components','surface'],
      motion_preset:['motion','preset'], sound_profile:['audio','profile'],
      sound_fx:['audio','enabled'], sound_volume:['audio','volume'],
      vibration_fx:['haptics','enabled'], haptic_strength:['haptics','strength'],
      animated_bg:['effects','animatedBackground'], cursor_fx:['effects','cursor'],
      marquee_fx:['effects','marquee'], background_style:['effects','backgroundStyle'],
      particle_density:['effects','particles'], theme_radius:['components','radius'],
      theme_border:['components','border'], theme_shadow:['components','shadow'],
      admin_layout:['layout','adminDashboard'], admin_shell:['layout','adminShell'],
      public_layout:['layout','publicLanding'], public_raffle_layout:['layout','publicRaffle'],
      icon_pack:['icons','pack'], icon_style:['icons','style'], type_scale:['typography','scale'],
      dashboard_density:['layout','density'], navigation_style:['layout','navigation'],
      button_style:['components','buttons'], card_style:['components','cards'],
      table_style:['components','tables'], chart_style:['components','charts'],
      custom_bg_url:['effects','customBackground']
    };
    Object.entries(map).forEach(([legacyKey,path]) => {
      if (p[legacyKey] === undefined) return;
      const [group,key] = path;
      const value = ['font_preset','font_display','font_interface'].includes(legacyKey) ? (FONT_FAMILIES[p[legacyKey]] || p[legacyKey]) : p[legacyKey];
      p[group] = {...(p[group] || {}), [key]:value};
      if (legacyKey === 'font_preset') p[group].display = value;
      delete p[legacyKey];
    });
    return p;
  }

  function resolve(cfg) {
    const source = cfg && typeof cfg === 'object' ? cfg : {};
    const id = catalog[source.theme] ? source.theme : 'marlow';
    const preset = catalog[id];
    const library = source.theme_library && typeof source.theme_library === 'object' && !Array.isArray(source.theme_library)
      ? source.theme_library : null;
    const hasProfile = !!(library && library[id] && typeof library[id] === 'object');
    const storedProfile = hasProfile ? library[id] : null;
    // Los perfiles anteriores a v2 eran copias de ajustes globales y no deben
    // sobrescribir los paquetes independientes de cada tema.
    const versionedProfile = storedProfile && Number(storedProfile.bundle_version) === 2;
    const legacyActiveBackground = !versionedProfile && id === source.theme && storedProfile?.custom_bg_url
      ? {custom_bg_url: storedProfile.custom_bg_url}
      : {};
    const legacy = !library || Object.keys(library).length === 0
      ? Object.fromEntries(legacyKeys.filter(k => source[k] !== undefined).map(k => [k, source[k]]))
      : legacyActiveBackground;
    const profile = versionedProfile ? storedProfile : legacy;
    const merged = deepMerge(preset, normalizeProfilePatch(profile));

    const aliases = {
      theme: id,
      theme_bundle: merged,
      primary_color: merged.palette.primary,
      secondary_color: merged.palette.secondary,
      font_preset: FONT_KEYS[merged.typography.interface] || 'manrope',
      font_interface: FONT_KEYS[merged.typography.interface] || 'manrope',
      font_display: FONT_KEYS[merged.typography.display] || 'manrope',
      visual_style: merged.components.surface,
      motion_preset: merged.motion.preset,
      sound_profile: merged.audio.profile,
      sound_fx: merged.audio.enabled,
      sound_volume: merged.audio.volume,
      vibration_fx: merged.haptics.enabled,
      haptic_strength: merged.haptics.strength,
      animated_bg: merged.effects.animatedBackground,
      cursor_fx: merged.effects.cursor,
      marquee_fx: merged.effects.marquee,
      background_style: merged.effects.backgroundStyle,
      particle_density: merged.effects.particles,
      theme_radius: merged.components.radius,
      theme_border: merged.components.border,
      theme_shadow: merged.components.shadow,
      admin_layout: merged.layout.adminDashboard,
      admin_shell: merged.layout.adminShell,
      public_layout: merged.layout.publicLanding,
      public_raffle_layout: merged.layout.publicRaffle,
      icon_pack: merged.icons.pack,
      icon_style: merged.icons.style,
      type_scale: merged.typography.scale,
      dashboard_density: merged.layout.density,
      navigation_style: merged.layout.navigation,
      button_style: merged.components.buttons,
      card_style: merged.components.cards,
      table_style: merged.components.tables,
      chart_style: merged.components.charts
    };
    if (merged.effects.customBackground) aliases.custom_bg_url = merged.effects.customBackground;
    else if (profile && Object.prototype.hasOwnProperty.call(profile, 'custom_bg_url')) aliases.custom_bg_url = profile.custom_bg_url;
    else aliases.custom_bg_url = null;
    return {...source, ...aliases};
  }

  function applyDOM(cfg, root) {
    if (typeof window !== 'undefined' && window.location && new URLSearchParams(window.location.search).get('theme_preview') === '1') {
      document.documentElement.classList.add('theme-preview-mode');
      const previewRoot = document.getElementById('app');
      if (previewRoot) previewRoot.setAttribute('inert', '');
    }
    const node = root || (typeof document !== 'undefined' ? document.body : null);
    if (!node || !cfg) return cfg;
    const resolved = cfg.theme_bundle ? cfg : resolve(cfg);
    const b = resolved.theme_bundle;
    node.dataset.themeId = b.id;
    node.dataset.adminLayout = b.layout.adminDashboard;
    node.dataset.adminShell = b.layout.adminShell;
    node.dataset.publicLayout = b.layout.publicLanding;
    node.dataset.publicRaffleLayout = b.layout.publicRaffle;
    node.dataset.dashboardDensity = b.layout.density;
    node.dataset.iconPack = b.icons.pack;
    node.dataset.iconStyle = b.icons.style;
    node.dataset.typeScale = b.typography.scale;
    node.dataset.navigationStyle = b.layout.navigation;
    const vars = {
      '--theme-bg': b.palette.background,
      '--theme-bg-alt': b.palette.backgroundAlt,
      '--theme-surface': b.palette.surface,
      '--theme-surface-raised': b.palette.surfaceRaised,
      '--theme-text': b.palette.text,
      '--theme-muted': b.palette.muted,
      '--theme-primary': b.palette.primary,
      '--theme-secondary': b.palette.secondary,
      '--theme-border-color': b.palette.border,
      '--theme-radius': b.components.radius,
      '--theme-shadow': b.components.shadow,
      '--theme-font-display': "'" + b.typography.display + "',system-ui,sans-serif",
      '--theme-font-interface': "'" + b.typography.interface + "',system-ui,sans-serif",
      '--theme-font-mono': "'" + b.typography.mono + "',ui-monospace,monospace",
      '--theme-motion-duration': b.motion.speed === 'fast' ? '160ms' : b.motion.speed === 'slow' ? '420ms' : '260ms',
      '--bg': b.palette.background,
      '--bg2': b.palette.backgroundAlt,
      '--card': b.palette.surface,
      '--card-solid': b.palette.surfaceRaised,
      '--tx': b.palette.text,
      '--mu': b.palette.muted,
      '--line': b.palette.border,
      '--ac': b.palette.primary,
      '--ac2': b.palette.secondary,
      '--font-body': "'" + b.typography.interface + "',system-ui,sans-serif",
      '--font-display': "'" + b.typography.display + "',system-ui,sans-serif",
      '--font-mono': "'" + b.typography.mono + "',ui-monospace,monospace"
    };
    Object.entries(vars).forEach(([key,value]) => node.style.setProperty(key,value));
    const meta = typeof document !== 'undefined' ? document.querySelector('meta[name="theme-color"]') : null;
    if (meta && b.palette.background) meta.setAttribute('content', b.palette.background);
    return resolved;
  }

  global.RIFAS_THEME_CATALOG = catalog;
  global.resolveRifasThemeBundle = resolve;
  global.applyRifasThemeBundle = resolve;
  global.applyRifasThemeDOM = applyDOM;
})(window);
