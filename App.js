import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Font from 'expo-font';
import { useFonts } from 'expo-font';
import * as DocumentPicker from 'expo-document-picker';
import { extractDocument } from './src/documentImport';
import { SAMPLE_ARTICLES } from './src/data';
import { localDateKey, splitReadingSeconds, getActivityWeek, formatMinuteCount, formatMinutePhrase } from './src/readingActivity.cjs';
import { DEFAULT_READER_FONT_ASSETS, DEFAULT_READER_FONT_ID, READER_FONTS, READER_FONT_BY_ID, getReaderFontAssets } from './src/readerFonts';

const COLORS = {
  ink: '#242821',
  muted: '#656E64',
  paper: '#F6F4EF',
  white: '#FCFBF8',
  line: '#E5E2DA',
  green: '#233128',
  greenSoft: '#E8EEE7',
  lime: '#D2DDD0',
  orange: '#CBB897',
  orangeSoft: '#F1EAE1',
};

const NAV_ITEMS = [
  { id: 'library', label: 'Library', icon: 'book-outline', activeIcon: 'book' },
  { id: 'progress', label: 'Progress', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

const SPEEDS = [150, 250, 350, 500, 750];
const FONT_SCALE_MIN = 0.75;
const FONT_SCALE_MAX = 2;
const TRANSCRIPT_SPACING_OPTIONS = [
  { id: 'compact', label: 'Compact', multiplier: 1.45 },
  { id: 'balanced', label: 'Balanced', multiplier: 1.6 },
  { id: 'airy', label: 'Airy', multiplier: 1.8 },
];

function resolveReaderFontFamily(font, weight = 'regular') {
  if (font?.system) {
    if (Platform.OS === 'android') return 'serif';
    if (Platform.OS === 'web') return 'Georgia, "Times New Roman", serif';
    return 'Georgia';
  }
  return weight === 'bold' ? font.boldFamily : font.regularFamily;
}

function Icon({ name, size = 20, color = COLORS.ink, style }) {
  return <Ionicons name={name} size={size} color={color} style={style} accessible={false} importantForAccessibility="no" />;
}

function GentleTransition({ children, transitionKey, reduceMotion, animateOnMount = false, style }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const firstRender = useRef(true);
  useEffect(() => {
    const isFirstRender = firstRender.current;
    firstRender.current = false;
    if (isFirstRender && !animateOnMount) return undefined;
    if (reduceMotion) {
      opacity.setValue(1);
      return undefined;
    }
    opacity.setValue(0.94);
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: 170,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [transitionKey, reduceMotion, animateOnMount, opacity]);
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

function BrandMark({ compact = false }) {
  return (
    <View style={styles.brandRow}>
      <View style={[styles.brandMark, compact && styles.brandMarkSmall]}>
        <View style={styles.brandMarkDot} />
        <View style={styles.brandMarkLine} />
        <View style={[styles.brandMarkLine, styles.brandMarkLineShort]} />
      </View>
      {!compact && <Text style={styles.brandName}>pace</Text>}
    </View>
  );
}

function NavButton({ item, active, onPress, compact = false, dark = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        compact ? styles.bottomNavItem : styles.sideNavItem,
        active && (compact ? styles.bottomNavItemActive : styles.sideNavItemActive),
        compact && dark && active && styles.bottomNavItemActiveDark,
        pressed && styles.pressed,
      ]}
    >
      <Icon
        name={active ? item.activeIcon : item.icon}
        size={compact ? 21 : 19}
        color={active ? (compact ? (dark ? '#F4F4F1' : COLORS.green) : COLORS.lime) : (compact ? (dark ? '#9A9B97' : '#69746A') : '#AAB4AB')}
      />
      <Text style={[compact ? styles.bottomNavLabel : styles.sideNavLabel, active && (compact ? styles.bottomNavLabelActive : styles.sideNavLabelActive), compact && dark && styles.bottomNavLabelDark, compact && dark && active && styles.bottomNavLabelActiveDark]}>
        {item.label}
      </Text>
    </Pressable>
  );
}

function Sidebar({ activeTab, onChange }) {
  return (
    <View style={styles.sidebar}>
      <View>
        <BrandMark />
        <Text style={styles.sidebarSectionLabel}>YOUR SPACE</Text>
        <View style={styles.sidebarNav}>
          {NAV_ITEMS.slice(0, 3).map((item) => (
            <NavButton key={item.id} item={item} active={activeTab === item.id} onPress={() => onChange(item.id)} />
          ))}
        </View>
      </View>
      <View style={styles.sidebarBottom}>
        <View style={styles.sidebarTip}>
          <View style={styles.sidebarTipIcon}>
            <Icon name="sparkles-outline" size={16} color={COLORS.lime} />
          </View>
          <Text style={styles.sidebarTipEyebrow}>A LITTLE GOES A LONG WAY</Text>
          <Text style={styles.sidebarTipTitle}>Your next 10 minutes are yours.</Text>
          <Text style={styles.sidebarTipBody}>A few focused pages can make a lovely habit.</Text>
        </View>
        <Pressable onPress={() => onChange('settings')} style={({ pressed }) => [styles.profileRow, pressed && styles.pressed]}>
          <View style={styles.avatar}><Text style={styles.avatarText}>P</Text></View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>Your reading space</Text>
            <Text style={styles.profileCaption}>Preferences & goals</Text>
          </View>
          <Icon name="ellipsis-horizontal" size={19} color="#AAB4AB" />
        </Pressable>
      </View>
    </View>
  );
}

function BottomNavigation({ activeTab, onChange, bottomInset = 0, dark = false }) {
  return (
    <View style={[styles.bottomNav, dark && styles.bottomNavDark, { height: 72 + bottomInset, paddingBottom: Math.max(2, bottomInset) }]}>
      {NAV_ITEMS.map((item) => (
        <NavButton key={item.id} item={item} active={activeTab === item.id} onPress={() => onChange(item.id)} compact dark={dark} />
      ))}
    </View>
  );
}

function PageHeader({ eyebrow, title, subtitle, action, mobile }) {
  return (
    <View style={[styles.pageHeader, mobile && styles.pageHeaderMobile]}>
      <View style={styles.pageHeaderCopy}>
        {!!eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
        <Text style={[styles.pageTitle, mobile && styles.pageTitleMobile]}>{title}</Text>
        {!!subtitle && <Text style={styles.pageSubtitle}>{subtitle}</Text>}
      </View>
      {!!action && <View style={styles.pageHeaderAction}>{action}</View>}
    </View>
  );
}

function ActionButton({ label, icon, onPress, subtle = false }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.actionButton, subtle && styles.actionButtonSubtle, pressed && styles.pressed]}>
      {icon && <Icon name={icon} size={17} color={subtle ? COLORS.ink : COLORS.white} />}
      <Text style={[styles.actionButtonText, subtle && styles.actionButtonTextSubtle]}>{label}</Text>
    </Pressable>
  );
}

function StatCard({ icon, iconColor, iconBackground, value, label, footnote, meter, variant = 'white' }) {
  return (
    <View style={[styles.statCard, variant === 'green' && styles.statCardGreen]}>
      <View style={styles.statTop}>
        <View style={[styles.statIcon, { backgroundColor: iconBackground }]}>
          <Icon name={icon} size={17} color={iconColor} />
        </View>
        {!!footnote && <Text style={[styles.statFootnote, variant === 'green' && styles.statFootnoteGreen]}>{footnote}</Text>}
      </View>
      <Text style={[styles.statValue, variant === 'green' && styles.statValueGreen]}>{value}</Text>
      <Text style={[styles.statLabel, variant === 'green' && styles.statLabelGreen]}>{label}</Text>
      {!!meter && (
        <View style={styles.statMeterTrack}>
          <View style={[styles.statMeterFill, { width: `${meter}%` }]} />
        </View>
      )}
    </View>
  );
}

function CoverArt({ article, small = false }) {
  const lines = (article.coverWord || article.category || 'READ').split('\n');
  return (
    <View style={[styles.coverArt, small && styles.coverArtSmall, { backgroundColor: article.cover || '#E2E8DF' }]}>
      <View style={[styles.coverSun, { backgroundColor: article.ink || '#48604D' }]} />
      <View style={styles.coverWords}>
        {lines.map((line, index) => (
          <Text key={`${line}-${index}`} numberOfLines={1} style={[styles.coverWord, small && styles.coverWordSmall, { color: article.ink || '#48604D' }]}>
            {line}
          </Text>
        ))}
      </View>
      <View style={[styles.coverRule, { backgroundColor: article.ink || '#48604D' }]} />
    </View>
  );
}

function ArticleCard({ article, onPress, mobile = false, grid = false }) {
  const percent = Math.round((article.progress || 0) * 100);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.articleCard, grid && styles.articleCardGrid, mobile && styles.articleCardMobile, pressed && styles.articleCardPressed]}
    >
      <CoverArt article={article} small />
      <View style={styles.articleCardBody}>
        <View style={styles.articleCardTop}>
          <Text style={styles.categoryText}>{article.sourceType === 'import' ? `${(article.sourceFormat || 'document').toUpperCase()} IMPORT` : (article.custom ? 'YOUR TEXT' : article.category.toUpperCase())}</Text>
          <Icon name="open-outline" size={16} color="#919A92" />
        </View>
        <Text style={styles.articleTitle} numberOfLines={1}>{article.title}</Text>
        <Text style={styles.articleSubtitle} numberOfLines={2}>{article.subtitle || article.body.slice(0, 72)}</Text>
        <View style={styles.articleCardFooter}>
          <Text style={styles.articleMetaText}>{article.author || 'Personal library'} · {article.readTime} min</Text>
          {percent > 0 ? <Text style={styles.articlePercent}>{percent}%</Text> : <Text style={styles.articleMetaText}>Ready when you are</Text>}
        </View>
        <View style={styles.articleProgressTrack}>
          <View style={[styles.articleProgressFill, { width: `${percent}%` }]} />
        </View>
      </View>
    </Pressable>
  );
}

function SectionTitle({ title, actionLabel, onAction }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {!!actionLabel && (
        <Pressable onPress={onAction} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
          <Text style={styles.textActionLabel}>{actionLabel}</Text>
          <Icon name="chevron-forward" size={14} color={COLORS.green} />
        </Pressable>
      )}
    </View>
  );
}

function HomeScreen({ articles, activity = [], dailyGoal = 15, readingSpeed = 300, onOpen, onAdd, onShowLibrary, mobile, width, onSettings }) {
  const continueArticle = articles.find((article) => article.progress > 0 && article.progress < 1) || articles[0];
  const weekActivity = getActivityWeek(activity);
  const weeklySeconds = weekActivity.reduce((sum, day) => sum + day.seconds, 0);
  const activeDays = weekActivity.filter((day) => day.seconds > 0).length;
  const weeklyGoalSeconds = dailyGoal * 7 * 60;
  const weeklyGoalProgress = Math.min(100, Math.floor((weeklySeconds / weeklyGoalSeconds) * 100));
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const today = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  const featured = continueArticle;
  const showArt = width > 620;
  const recent = articles.slice(0, 3);

  return (
    <View>
      <PageHeader
        eyebrow={today.toUpperCase()}
        title={greeting + '.'}
        subtitle="A good day to make time for a good story."
        mobile={mobile}
        action={
          <Pressable onPress={onSettings} style={({ pressed }) => [styles.headerAvatarButton, pressed && styles.pressed]} accessibilityLabel="Open settings">
            <View style={styles.avatar}><Text style={styles.avatarText}>P</Text></View>
            {!mobile && <View><Text style={styles.headerUserName}>Your space</Text><Text style={styles.headerUserCaption}>Reading settings</Text></View>}
          </Pressable>
        }
      />

      <View style={styles.statsRow}>
        <StatCard icon="calendar-outline" iconColor="#806A48" iconBackground="#F0EADD" value={`${activeDays} ${activeDays === 1 ? 'day' : 'days'}`} label="With reading this week" footnote="NO STREAK REQUIRED" />
        <StatCard icon="time-outline" iconColor="#395947" iconBackground="#E7F0E7" value={`${formatMinuteCount(weeklySeconds)} min`} label="Time while the reader plays" footnote={`${weeklyGoalProgress}% OF WEEKLY INTENTION`} meter={weeklyGoalProgress} variant="green" />
      </View>

      <View style={[styles.heroCard, mobile && styles.heroCardMobile]}>
        <View style={styles.heroCopy}>
          <View style={styles.heroBadge}>
            <View style={styles.heroBadgeDot} />
            <Text style={styles.heroBadgeText}>{featured ? 'PICK UP WHERE YOU LEFT OFF' : 'YOUR NEXT READING'}</Text>
          </View>
          <Text style={[styles.heroTitle, mobile && styles.heroTitleMobile]}>{featured ? `One good idea${showArt ? '\n' : ' '}at a time.` : 'Make room for a first read.'}</Text>
          <Text style={styles.heroDescription}>
            {featured ? <>{featured.title} <Text style={styles.heroDescriptionMuted}>· {featured.readTime} min read</Text></> : 'Add a reading to begin.'}
          </Text>
          <Pressable onPress={featured ? () => onOpen(featured) : onShowLibrary} style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}>
            <Text style={styles.heroButtonText}>{featured ? 'Continue reading' : 'Open your library'}</Text>
            <Icon name="arrow-forward" size={17} color={COLORS.green} />
          </Pressable>
        </View>
        {showArt && (
          <View style={styles.heroArt}>
            <View style={styles.heroOrbit} />
            <View style={styles.heroArtCard}>
              <View style={styles.heroArtTop}>
                <View style={styles.heroArtDot} />
                <Text style={styles.heroArtLabel}>RSVP PREVIEW</Text>
                <Icon name="ellipsis-horizontal" size={17} color="#829083" />
              </View>
              <View style={styles.heroWordRow}>
                <Text style={styles.heroWordBefore}>atten</Text><Text style={styles.heroWordFocus}>t</Text><Text style={styles.heroWordAfter}>ion</Text>
              </View>
              <View style={styles.heroArtBottom}>
                <Text style={styles.heroArtBottomText}>{readingSpeed} WPM</Text>
                <View style={styles.heroArtDivider} />
                <Text style={styles.heroArtBottomText}>RSVP READING</Text>
              </View>
            </View>
            <View style={styles.heroArtTag}><Icon name="sparkles" size={13} color={COLORS.lime} /><Text style={styles.heroArtTagText}>Find your flow</Text></View>
          </View>
        )}
      </View>

      <View style={styles.librarySection}>
        <SectionTitle title="Keep the good ideas going" actionLabel="Your library" onAction={onShowLibrary} />
        <View style={[styles.articleGrid, width > 760 && styles.articleGridWide]}>
          {recent.map((article) => (
            <ArticleCard key={article.id} article={article} onPress={() => onOpen(article)} mobile={mobile} grid={width > 760} />
          ))}
          {recent.length === 0 && <EmptyState title="Your reading list is ready" body="Add an article or a few notes to start your library." action="Add your first text" onPress={onAdd} />}
        </View>
      </View>

      <Pressable onPress={onAdd} style={({ pressed }) => [styles.addReadingCard, pressed && styles.pressed]}>
        <View style={styles.addReadingIcon}><Icon name="add" size={20} color={COLORS.green} /></View>
        <View style={styles.addReadingCopy}>
          <Text style={styles.addReadingTitle}>Bring something of your own</Text>
          <Text style={styles.addReadingSubtitle}>Paste an article, a chapter, or a note to read at your pace.</Text>
        </View>
        <Icon name="arrow-forward" size={18} color="#607466" />
      </Pressable>
    </View>
  );
}

function EmptyState({ title, body, action, onPress }) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyStateIcon}><Icon name="book-outline" size={21} color="#58705E" /></View>
      <Text style={styles.emptyStateTitle}>{title}</Text>
      <Text style={styles.emptyStateBody}>{body}</Text>
      {!!action && <Pressable onPress={onPress} style={styles.emptyStateAction}><Text style={styles.emptyStateActionText}>{action}</Text></Pressable>}
    </View>
  );
}

function SearchField({ value, onChangeText }) {
  return (
    <View style={styles.searchField}>
      <Icon name="search" size={18} color="#5F6B61" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Search your reading list"
        placeholderTextColor="#616D63"
        style={styles.searchInput}
        returnKeyType="search"
        accessibilityLabel="Search your reading list"
      />
      {!!value && <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color="#69746A" /></Pressable>}
    </View>
  );
}

function FilterChip({ label, active, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.filterChip, active && styles.filterChipActive, pressed && styles.pressed]}>
      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function ReferenceMotionButton({ children, onPress, style, containerStyle, accessibilityLabel, accessibilityRole = 'button', accessibilityState, disabled = false, reduceMotion = false }) {
  const hover = useRef(new Animated.Value(0)).current;
  const pressed = useRef(new Animated.Value(0)).current;
  const [focused, setFocused] = useState(false);
  const animate = (value, toValue) => {
    if (reduceMotion) {
      value.stopAnimation();
      value.setValue(0);
      return;
    }
    Animated.spring(value, {
      toValue,
      damping: 18,
      stiffness: 210,
      mass: 0.72,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  const hoverY = hover.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });
  const pressY = pressed.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const hoverScale = hover.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] });
  const pressScale = pressed.interpolate({ inputRange: [0, 1], outputRange: [1, 0.975] });
  const hoverRotation = hover.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-0.35deg'] });
  return (
    <Animated.View style={[containerStyle, { transform: [{ translateY: Animated.add(hoverY, pressY) }, { rotateZ: hoverRotation }, { scale: hoverScale }, { scale: pressScale }] }]}>
      <Pressable
        disabled={disabled}
        onPress={onPress}
        onHoverIn={() => !disabled && animate(hover, 1)}
        onHoverOut={() => animate(hover, 0)}
        onPressIn={() => !disabled && animate(pressed, 1)}
        onPressOut={() => animate(pressed, 0)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        style={[styles.referenceMotionButtonBody, style, focused && Platform.OS === 'web' && styles.referenceMotionButtonFocus]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function FloatingReferenceBook({ children, phase = 0, reduceMotion = false }) {
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    drift.stopAnimation();
    if (reduceMotion) {
      drift.setValue(0);
      return undefined;
    }
    const floatCycle = Animated.loop(Animated.sequence([
      Animated.delay(Math.round(phase * 240)),
      Animated.timing(drift, { toValue: 1, duration: 2600 + Math.round(phase * 370), easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(drift, { toValue: 0, duration: 3100 + Math.round(phase * 430), easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
    ]));
    floatCycle.start();
    return () => floatCycle.stop();
  }, [drift, phase, reduceMotion]);
  const lift = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -(5 + phase * 2)] });
  const tilt = drift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${phase % 2 === 0 ? 1 : -1}deg`] });
  return <Animated.View style={{ transform: [{ translateY: lift }, { rotateZ: tilt }] }}>{children}</Animated.View>;
}

function ReferenceHeader({ activePage, articleCount, mobile, reduceMotion, onShowIntro, onEnterLibrary, onTabChange }) {
  const nav = [
    { id: 'index', label: 'Index', onPress: onShowIntro },
    { id: 'library', label: 'Library', onPress: onEnterLibrary },
    { id: 'progress', label: 'Progress', onPress: () => onTabChange('progress') },
    { id: 'settings', label: 'Settings', onPress: () => onTabChange('settings') },
  ];
  return (
    <View style={[styles.referenceHeader, mobile && styles.referenceHeaderMobile]}>
      <ReferenceMotionButton onPress={onShowIntro} style={styles.referenceWordmark} accessibilityRole="button" accessibilityLabel="Pace index" reduceMotion={reduceMotion}>
        <View style={styles.referenceLogoBox}><Text style={styles.referenceLogoLetter}>P</Text></View>
        <View style={styles.referenceBrandCopy}>
          <Text style={styles.referenceBrandName}>PACE<Text style={styles.referenceBrandMark}>®</Text></Text>
          {!mobile && <Text style={styles.referenceBrandCaption}>A READING SPACE</Text>}
        </View>
      </ReferenceMotionButton>
      {mobile ? (
        <ReferenceMotionButton
          onPress={activePage === 'index' ? onEnterLibrary : onShowIntro}
          style={styles.referenceMobileAction}
          accessibilityRole="button"
          reduceMotion={reduceMotion}
        >
          <Text style={styles.referenceMobileActionText}>{activePage === 'index' ? 'ENTER LIBRARY' : 'INDEX'}</Text>
          <Icon name={activePage === 'index' ? 'arrow-forward' : 'arrow-back'} size={15} color="#F2F2EF" />
        </ReferenceMotionButton>
      ) : (
        <View style={styles.referenceHeaderNav}>
          {nav.map((item) => (
            <ReferenceMotionButton key={item.id} onPress={item.onPress} style={styles.referenceNavButton} accessibilityRole="button" accessibilityState={{ selected: activePage === item.id }} reduceMotion={reduceMotion}>
              <Text style={[styles.referenceNavText, activePage === item.id && styles.referenceNavTextActive]}>
                {item.label}
                {item.id === 'library' && <Text style={styles.referenceNavCount}> {String(articleCount).padStart(2, '0')}</Text>}
              </Text>
              {activePage === item.id && <View style={styles.referenceNavUnderline} />}
            </ReferenceMotionButton>
          ))}
        </View>
      )}
    </View>
  );
}

function ReferenceReveal({ children, delay = 0, reduceMotion, style }) {
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const animation = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(progress, {
        toValue: 1,
        duration: 680,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [delay, progress, reduceMotion]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

function ReferenceDrift({ children, reduceMotion, phase = 0, style }) {
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    drift.stopAnimation();
    if (reduceMotion) {
      drift.setValue(0);
      return undefined;
    }
    const float = Animated.loop(Animated.sequence([
      Animated.delay(Math.round(phase * 530)),
      Animated.timing(drift, { toValue: 1, duration: 5800 + Math.round(phase * 410), easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(drift, { toValue: 0, duration: 6400 + Math.round(phase * 470), easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
    ]));
    float.start();
    return () => float.stop();
  }, [drift, phase, reduceMotion]);
  const lift = drift.interpolate({ inputRange: [0, 1], outputRange: [1.5, -1.5] });
  const tilt = drift.interpolate({ inputRange: [0, 1], outputRange: ['-0.08deg', '0.08deg'] });
  return <Animated.View style={[style, { transform: [{ translateY: lift }, { rotateZ: tilt }] }]}>{children}</Animated.View>;
}

function ReferenceIntroAtmosphere({ reduceMotion, mobile }) {
  const rotation = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    rotation.stopAnimation();
    drift.stopAnimation();
    if (reduceMotion) {
      rotation.setValue(0);
      drift.setValue(0);
      return undefined;
    }
    const orbit = Animated.loop(Animated.timing(rotation, {
      toValue: 1,
      duration: 68000,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    }));
    const float = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 8200, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(drift, { toValue: 0, duration: 9400, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
    ]));
    orbit.start();
    float.start();
    return () => {
      orbit.stop();
      float.stop();
    };
  }, [drift, reduceMotion, rotation]);
  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const floatY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -12] });
  const floatScale = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] });
  return (
    <View pointerEvents="none" style={styles.referenceIntroAtmosphere}>
      <Animated.View style={[styles.referenceIntroOrbit, mobile && styles.referenceIntroOrbitMobile, { transform: [{ rotateZ: spin }, { translateY: floatY }, { scale: floatScale }] }]}>
        <View style={[styles.referenceIntroOrbitDot, styles.referenceIntroOrbitDotTop]} />
        <View style={[styles.referenceIntroOrbitDot, styles.referenceIntroOrbitDotRight]} />
        <View style={[styles.referenceIntroOrbitDot, styles.referenceIntroOrbitDotBottom]} />
        <View style={[styles.referenceIntroOrbitDot, styles.referenceIntroOrbitDotLeft]} />
        <View style={[styles.referenceIntroOrbitMarker, styles.referenceIntroOrbitMarkerTop]} />
      </Animated.View>
      <Animated.View style={[styles.referenceIntroHalo, mobile && styles.referenceIntroHaloMobile, { transform: [{ translateY: floatY }] }]} />
    </View>
  );
}

function IntroScreen({ articles, onEnter, onShowIntro, onTabChange, mobile, reduceMotion }) {
  const categoryCounts = articles.reduce((counts, article) => {
    const category = article.custom ? 'Personal' : (article.category || 'Reading');
    counts[category] = (counts[category] || 0) + 1;
    return counts;
  }, {});
  const categories = Object.entries(categoryCounts).slice(0, 4);
  return (
    <ScrollView
      style={styles.referenceIntroScroll}
      contentContainerStyle={[styles.referenceIntroScrollContent, mobile && styles.referenceIntroScrollContentMobile]}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.referenceIntroPage, mobile && styles.referenceIntroPageMobile, { minHeight: Platform.OS === 'web' ? '100vh' : undefined }]}>
        <ReferenceIntroAtmosphere reduceMotion={reduceMotion} mobile={mobile} />
        <View pointerEvents="none" style={styles.referenceIntroWatermarkWrap}>
          <Text style={[styles.referenceIntroWatermark, mobile && styles.referenceIntroWatermarkMobile]}>P</Text>
        </View>
        <ReferenceReveal delay={30} reduceMotion={reduceMotion} style={{ width: '100%' }}>
          <ReferenceHeader
            activePage="index"
            articleCount={articles.length}
            mobile={mobile}
            onShowIntro={onShowIntro}
            onEnterLibrary={onEnter}
            onTabChange={onTabChange}
            reduceMotion={reduceMotion}
          />
        </ReferenceReveal>
        <View style={[styles.referenceIntroBody, mobile && styles.referenceIntroBodyMobile]}>
          <ReferenceReveal delay={120} reduceMotion={reduceMotion} style={{ width: '100%' }}>
            <ReferenceDrift reduceMotion={reduceMotion} phase={0.3} style={{ width: '100%' }}>
            <View style={[styles.referenceIntroLeadRow, mobile && styles.referenceIntroLeadRowMobile]}>
              <Text style={styles.referenceIntroIndex}>(01)</Text>
              <View style={styles.referenceIntroLeadCopy}>
                <Text style={styles.referenceIntroKicker}>A LITTLE SPACE FOR YOUR ATTENTION</Text>
                <Text style={[styles.referenceIntroLead, mobile && styles.referenceIntroLeadMobile]}>A reading room for ideas worth returning to.</Text>
              </View>
              {!mobile && <Text style={styles.referenceIntroEditionNote}>READ SLOWLY. KEEP WHAT STAYS.</Text>}
            </View>
            </ReferenceDrift>
          </ReferenceReveal>

          <ReferenceReveal delay={260} reduceMotion={reduceMotion} style={{ width: '100%' }}>
            <ReferenceDrift reduceMotion={reduceMotion} phase={1.2} style={{ width: '100%' }}>
            <View style={[styles.referenceIntroEditionRow, mobile && styles.referenceIntroEditionRowMobile]}>
              <Text style={[styles.referenceIntroEditionWord, mobile && styles.referenceIntroEditionWordMobile]}>PACE<Text style={styles.referenceIntroSup}>®</Text></Text>
              <Text style={[styles.referenceIntroEditionVersion, mobile && styles.referenceIntroEditionVersionMobile]}>/V.01</Text>
              <Text style={[styles.referenceIntroEditionYear, mobile && styles.referenceIntroEditionYearMobile]}>(2026)</Text>
            </View>
            </ReferenceDrift>
          </ReferenceReveal>

          <ReferenceReveal delay={410} reduceMotion={reduceMotion} style={{ width: '100%' }}>
            <ReferenceDrift reduceMotion={reduceMotion} phase={2.1} style={{ width: '100%' }}>
            <View style={[styles.referenceIntroFooter, mobile && styles.referenceIntroFooterMobile]}>
              <View style={styles.referenceIntroCollection}>
                <Text style={styles.referenceIntroFooterLabel}>YOUR COLLECTION</Text>
                <Text style={styles.referenceIntroCollectionCount}>({String(articles.length).padStart(2, '0')}) READINGS</Text>
                {categories.map(([category, count]) => (
                  <Text key={category} style={styles.referenceIntroCategory}>({String(count).padStart(2, '0')}) {category}</Text>
                ))}
              </View>
              <View style={styles.referenceIntroDescriptionBlock}>
                <Text style={styles.referenceIntroFooterLabel}>(02) THE PRACTICE</Text>
                <Text style={styles.referenceIntroDescription}>Bring a book, an article, or a thought. Let each word arrive on its own, and make a little room for the ideas that stay with you.</Text>
              </View>
              <ReferenceMotionButton onPress={onEnter} style={styles.referenceEnterButton} accessibilityRole="button" reduceMotion={reduceMotion}>
                <Text style={styles.referenceEnterButtonLabel}>Enter library</Text>
                <Icon name="arrow-forward" size={19} color="#080808" />
              </ReferenceMotionButton>
            </View>
            </ReferenceDrift>
          </ReferenceReveal>
        </View>
        <ReferenceReveal delay={560} reduceMotion={reduceMotion} style={styles.referenceIntroBottomRule}>
          <View />
        </ReferenceReveal>
      </View>
    </ScrollView>
  );
}

function ReferenceBook({ article, number = 1, variant = 'center', mobile = false }) {
  if (!article) return null;
  const mini = variant === 'mini';
  const side = variant === 'side';
  const gallery = variant === 'gallery';
  const ink = article.ink || '#343A37';
  const coverWord = (article.coverWord || article.category || 'READ').replace(/\n/g, ' ');
  return (
    <View style={[
      styles.referenceBookFrame,
      mini && styles.referenceBookFrameMini,
      side && styles.referenceBookFrameSide,
      gallery && styles.referenceBookFrameGallery,
      mobile && !mini && (gallery ? styles.referenceBookFrameGalleryMobile : (side ? styles.referenceBookFrameSideMobile : styles.referenceBookFrameMobile)),
    ]}>
      <View style={[styles.referenceBookCover, { backgroundColor: article.cover || '#E5E4DC' }, (mini || gallery) && styles.referenceBookCoverMini, gallery && styles.referenceBookCoverGallery]}>
        <View style={[styles.referenceBookSun, { backgroundColor: ink }, mini && styles.referenceBookSunMini]} />
        <View style={[styles.referenceBookShape, { backgroundColor: ink }, mini && styles.referenceBookShapeMini]} />
        {!mini && (
          <View style={styles.referenceBookTopLine}>
            <Text style={[styles.referenceBookCategory, { color: ink }, gallery && styles.referenceBookCategoryGallery]} numberOfLines={1}>{article.custom ? 'PERSONAL' : (article.category || 'READING').toUpperCase()}</Text>
            <Text style={[styles.referenceBookNumber, { color: ink }, gallery && styles.referenceBookNumberGallery]}>{String(number).padStart(2, '0')}</Text>
          </View>
        )}
        <View style={[styles.referenceBookTitleBlock, mini && styles.referenceBookTitleBlockMini, gallery && styles.referenceBookTitleBlockGallery]}>
          {mini ? (
            <Text style={[styles.referenceBookMiniImprint, { color: ink }]} numberOfLines={3}>{(article.coverWord || article.category || 'READ').replace(/\n/g, ' ')}</Text>
          ) : (
            <>
              {gallery && <Text style={[styles.referenceBookCoverWord, { color: ink }, mobile && styles.referenceBookCoverWordMobile]} numberOfLines={2}>{coverWord}</Text>}
              <Text style={[styles.referenceBookTitle, { color: ink }, side && styles.referenceBookTitleSide, mobile && side && styles.referenceBookTitleSideMobile, mobile && !side && styles.referenceBookTitleMobile, gallery && styles.referenceBookTitleGallery, mobile && gallery && styles.referenceBookTitleGalleryMobile]} numberOfLines={4}>{article.title}</Text>
              {!(mobile && gallery) && <Text style={[styles.referenceBookSubtitle, { color: ink }, side && styles.referenceBookSubtitleSide, mobile && side && styles.referenceBookSubtitleSideMobile, gallery && styles.referenceBookSubtitleGallery]} numberOfLines={2}>{article.subtitle || article.category}</Text>}
            </>
          )}
        </View>
        {!mini && (
          <View style={styles.referenceBookBottomLine}>
            <Text style={[styles.referenceBookAuthor, { color: ink }, gallery && styles.referenceBookAuthorGallery]} numberOfLines={1}>{article.author || 'Pace Library'}</Text>
            <View style={[styles.referenceBookRule, { backgroundColor: ink }]} />
          </View>
        )}
      </View>
    </View>
  );
}

function ReferenceWheel({ articles, onOpen, reduceMotion, mobile, width }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [pendingIndex, setPendingIndex] = useState(null);
  const [pendingDirection, setPendingDirection] = useState(1);
  const turnProgress = useRef(new Animated.Value(0)).current;
  const orbitProgress = useRef(new Animated.Value(0)).current;
  const touchStartX = useRef(null);
  const turn = useCallback((direction) => {
    if (articles.length < 2 || pendingIndex !== null) return;
    const nextIndex = (activeIndex + direction + articles.length) % articles.length;
    if (reduceMotion) {
      setActiveIndex(nextIndex);
      return;
    }
    setPendingDirection(direction);
    setPendingIndex(nextIndex);
    turnProgress.setValue(0);
    Animated.timing(turnProgress, {
      toValue: 1,
      duration: 1120,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (!finished) {
        setPendingIndex(null);
        return;
      }
      setActiveIndex(nextIndex);
      setPendingIndex(null);
      turnProgress.setValue(0);
    });
  }, [activeIndex, articles.length, pendingIndex, reduceMotion, turnProgress]);

  useEffect(() => {
    if (articles.length < 1) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex((current) => current % articles.length);
  }, [articles.length]);

  useEffect(() => {
    if (reduceMotion || !autoRotate || articles.length < 2) return undefined;
    const timer = setInterval(() => turn(1), 7600);
    return () => clearInterval(timer);
  }, [articles.length, autoRotate, reduceMotion, turn]);

  useEffect(() => {
    orbitProgress.stopAnimation();
    orbitProgress.setValue(0);
    if (reduceMotion) return undefined;
    const orbit = Animated.loop(Animated.timing(orbitProgress, {
      toValue: 1,
      duration: 59000,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    }));
    orbit.start();
    return () => orbit.stop();
  }, [orbitProgress, reduceMotion]);

  if (articles.length === 0) {
    return <View style={styles.referenceWheelEmpty}><Text style={styles.referenceWheelEmptyText}>The next page is yours to add.</Text></View>;
  }

  const article = articles[activeIndex];
  const incoming = pendingIndex === null ? null : articles[pendingIndex];
  const libraryWidth = Math.min(width, 1440);
  const stageWidth = Math.max(240, libraryWidth - (mobile ? 32 : 60));
  const centerX = stageWidth / 2;
  const stageHeight = mobile ? 430 : 540;
  const orbitBookWidth = mobile ? 132 : 212;
  const orbitBookHeight = mobile ? 176 : 286;
  const centerY = mobile ? 115 : 177;
  const radiusX = Math.min(mobile ? 310 : 560, stageWidth * (mobile ? 0.38 : 0.36));
  const radiusY = mobile ? 138 : 250;
  const slotAngle = Math.PI / 3.5;
  const progressStops = [0, 0.25, 0.5, 0.75, 1];
  const orbitRotation = orbitProgress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const currentOpacity = turnProgress.interpolate({ inputRange: [0, 0.43, 1], outputRange: [1, 0.72, 0] });
  const incomingOpacity = turnProgress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.4, 1] });
  const captionOutY = turnProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -11] });
  const captionInY = turnProgress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const renderCaption = (item) => item && (
    <>
      <Text style={[styles.referenceWheelAuthor, mobile && styles.referenceWheelAuthorMobile]}>{item.author || 'PERSONAL LIBRARY'} · {item.category || 'READING'}</Text>
      <Text style={mobile ? styles.referenceWheelTitleMobile : styles.referenceWheelTitle} numberOfLines={mobile ? 2 : 3}>{item.title}</Text>
    </>
  );
  const getTouchX = (event, ending = false) => {
    const eventTouch = ending
      ? event.nativeEvent?.changedTouches?.[0]
      : event.nativeEvent?.touches?.[0];
    return eventTouch?.pageX ?? event.nativeEvent?.pageX ?? event.nativeEvent?.clientX ?? null;
  };
  const handleTouchStart = (event) => {
    touchStartX.current = getTouchX(event);
  };
  const handleTouchEnd = (event) => {
    const endX = getTouchX(event, true);
    if (touchStartX.current !== null && endX !== null) {
      const delta = endX - touchStartX.current;
      if (Math.abs(delta) > 42) turn(delta < 0 ? 1 : -1);
    }
    touchStartX.current = null;
  };

  return (
    <View
      style={[styles.referenceWheelStage, mobile && styles.referenceWheelStageMobile]}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      accessibilityLabel="Rotating reading shelf. Swipe horizontally or use the previous and next controls."
    >
      <View pointerEvents="none" style={styles.referenceWheelBackdrop}>
        <View style={[styles.referenceWheelOrbit, mobile && styles.referenceWheelOrbitMobile]} />
        <Animated.View style={[styles.referenceWheelOrbitSpinner, mobile && styles.referenceWheelOrbitSpinnerMobile, { transform: [{ rotateZ: orbitRotation }] }]}>
          <View style={[styles.referenceWheelOrbitDot, styles.referenceWheelOrbitDotTop]} />
          <View style={[styles.referenceWheelOrbitDot, styles.referenceWheelOrbitDotRight]} />
          <View style={[styles.referenceWheelOrbitDot, styles.referenceWheelOrbitDotBottom]} />
          <View style={[styles.referenceWheelOrbitDot, styles.referenceWheelOrbitDotLeft]} />
        </Animated.View>
        <View style={[styles.referenceWheelCore, mobile && styles.referenceWheelCoreMobile]} />
        <View style={styles.referenceWheelAxis} />
      </View>
      <View style={styles.referenceWheelTopMeta}>
        <Text style={styles.referenceWheelIndex}>{String(activeIndex + 1).padStart(2, '0')}</Text>
        <View style={[styles.referenceWheelTopActions, mobile && styles.referenceWheelTopActionsMobile]}>
          <Text style={styles.referenceWheelMeta}>{article.category?.toUpperCase() || 'PERSONAL'} · {article.readTime} MIN</Text>
          {articles.length > 1 && (
            <ReferenceMotionButton
              onPress={() => setAutoRotate((current) => !current)}
              style={[styles.referenceWheelAutoButton, autoRotate && !reduceMotion && styles.referenceWheelAutoButtonActive, reduceMotion && styles.referenceWheelAutoButtonDisabled]}
              accessibilityRole="button"
              accessibilityLabel={reduceMotion ? 'Automatic shelf rotation is off because Reduce Motion is enabled' : autoRotate ? 'Pause automatic shelf rotation' : 'Resume automatic shelf rotation'}
              accessibilityState={{ selected: autoRotate && !reduceMotion, disabled: reduceMotion }}
              disabled={reduceMotion}
              reduceMotion={reduceMotion}
            >
              <Icon name={autoRotate ? 'pause' : 'play'} size={13} color="#F1F1EE" />
              <Text style={styles.referenceWheelAutoButtonText}>{reduceMotion ? 'STILL' : autoRotate ? 'PAUSE' : 'RESUME'}</Text>
            </ReferenceMotionButton>
          )}
        </View>
      </View>

      {articles.map((item, index) => {
        const forwardSlot = (index - activeIndex + articles.length) % articles.length;
        const relativeSlot = forwardSlot > articles.length / 2 ? forwardSlot - articles.length : forwardSlot;
        if (Math.abs(relativeSlot) > 4) return null;
        const startAngle = relativeSlot * slotAngle;
        const angles = progressStops.map((stop) => startAngle - pendingDirection * slotAngle * stop);
        const xPositions = angles.map((angle) => radiusX * Math.sin(angle));
        const yPositions = angles.map((angle) => radiusY * (1 - Math.cos(angle)));
        const rotations = angles.map((angle) => `${Math.max(-58, Math.min(58, (angle / slotAngle) * 27))}deg`);
        const depth = angles.map((angle) => (Math.cos(angle) + 1) / 2);
        const scales = depth.map((value) => 0.62 + 0.38 * value);
        const opacities = depth.map((value) => 0.14 + 0.86 * Math.pow(value, 1.1));
        const translateX = turnProgress.interpolate({ inputRange: progressStops, outputRange: xPositions });
        const translateY = turnProgress.interpolate({ inputRange: progressStops, outputRange: yPositions });
        const rotateZ = turnProgress.interpolate({ inputRange: progressStops, outputRange: rotations });
        const scale = turnProgress.interpolate({ inputRange: progressStops, outputRange: scales });
        const opacity = turnProgress.interpolate({ inputRange: progressStops, outputRange: opacities });
        const isActive = index === activeIndex;
        const isIncoming = pendingIndex !== null && index === pendingIndex;
        const startDepth = depth[0];
        const zIndex = (pendingIndex !== null ? (isIncoming ? 26 : (isActive ? 23 : 8)) : (isActive ? 24 : Math.round(9 + 8 * startDepth)));
        return (
          <Animated.View
            key={item.id}
            style={[
              styles.referenceWheelOrbitBook,
              {
                width: orbitBookWidth,
                height: orbitBookHeight,
                left: centerX - orbitBookWidth / 2,
                top: centerY - orbitBookHeight / 2,
                zIndex,
                opacity,
                transform: [{ translateX }, { translateY }, { rotateZ }, { scale }],
              },
            ]}
          >
            <ReferenceMotionButton
              onPress={() => onOpen(item)}
              containerStyle={styles.referenceWheelOrbitButtonWrap}
              style={styles.referenceWheelOrbitPressable}
              accessibilityLabel={`Read ${item.title}`}
              reduceMotion={reduceMotion}
            >
              <FloatingReferenceBook phase={0.25 + index * 0.39} reduceMotion={reduceMotion}>
                <ReferenceBook article={item} number={index + 1} variant="gallery" mobile={mobile} />
              </FloatingReferenceBook>
            </ReferenceMotionButton>
          </Animated.View>
        );
      })}

      <View style={[mobile ? styles.referenceWheelMobileDetails : styles.referenceWheelTitleOverlay]}>
        {pendingIndex === null ? (
          <Animated.View style={{ opacity: currentOpacity, transform: [{ translateY: captionOutY }] }}>
            {renderCaption(article)}
          </Animated.View>
        ) : (
          <>
            <Animated.View style={{ opacity: currentOpacity, transform: [{ translateY: captionOutY }] }}>
              {renderCaption(article)}
            </Animated.View>
            <Animated.View style={[styles.referenceWheelCaptionIncoming, { opacity: incomingOpacity, transform: [{ translateY: captionInY }] }]}>
              {renderCaption(incoming)}
            </Animated.View>
          </>
        )}
      </View>

      <View style={[styles.referenceWheelControls, mobile && styles.referenceWheelControlsMobile]}>
        <ReferenceMotionButton onPress={() => turn(-1)} style={styles.referenceWheelArrow} accessibilityLabel="Previous reading" reduceMotion={reduceMotion}>
          <Icon name="arrow-back" size={17} color="#F4F4F1" />
        </ReferenceMotionButton>
        <View style={styles.referenceWheelControlLabel}>
          <Text style={styles.referenceWheelControlCount}>{String(activeIndex + 1).padStart(2, '0')} / {String(articles.length).padStart(2, '0')}</Text>
          <Text style={styles.referenceWheelControlHint}>ROTATING SHELF</Text>
        </View>
        <ReferenceMotionButton onPress={() => onOpen(article)} style={styles.referenceWheelReadButton} accessibilityRole="button" reduceMotion={reduceMotion}>
          <Text style={styles.referenceWheelReadButtonText}>Read this</Text>
          <Icon name="open-outline" size={16} color="#080808" />
        </ReferenceMotionButton>
        <ReferenceMotionButton onPress={() => turn(1)} style={styles.referenceWheelArrow} accessibilityLabel="Next reading" reduceMotion={reduceMotion}>
          <Icon name="arrow-forward" size={17} color="#F4F4F1" />
        </ReferenceMotionButton>
      </View>
    </View>
  );
}

function ReferenceListItem({ article, index, onOpen, reduceMotion }) {
  const progress = Math.round((article.progress || 0) * 100);
  return (
    <ReferenceMotionButton onPress={onOpen} style={styles.referenceListItem} accessibilityRole="button" accessibilityLabel={`Open ${article.title}${progress > 0 ? `, ${progress} percent read` : ''}`} reduceMotion={reduceMotion}>
      <Text style={styles.referenceListNumber}>{String(index + 1).padStart(2, '0')}</Text>
      <ReferenceBook article={article} number={index + 1} variant="mini" />
      <View style={styles.referenceListCopy}>
        <Text style={styles.referenceListCategory}>{article.sourceType === 'import' ? `${(article.sourceFormat || 'document').toUpperCase()} IMPORT` : (article.custom ? 'YOUR TEXT' : (article.category || 'READING').toUpperCase())}</Text>
        <Text style={styles.referenceListTitle} numberOfLines={1}>{article.title}</Text>
        <Text style={styles.referenceListSubtitle} numberOfLines={1}>{article.author || 'Personal library'} · {article.readTime} min</Text>
      </View>
      <View style={styles.referenceListProgressWrap}>
        {progress > 0 && <Text style={styles.referenceListProgressText}>{progress}%</Text>}
        <Icon name="open-outline" size={17} color="#92928D" />
      </View>
    </ReferenceMotionButton>
  );
}

function LibraryScreen({ articles, onOpen, onAdd, mobile, width, reduceMotion, onShowIntro, onTabChange, onEnterLibrary, arrivalId }) {
  const [view, setView] = useState('wheel');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const filters = ['All', 'In progress', 'Not started', 'Personal'];
  useEffect(() => {
    if (arrivalId) setView('wheel');
  }, [arrivalId]);
  const filtered = articles.filter((article) => {
    const searchMatch = `${article.title} ${article.author || ''} ${article.category || ''} ${article.subtitle || ''} ${article.sourceFormat || ''}`.toLowerCase().includes(query.toLowerCase());
    const filterMatch = filter === 'All' ||
      (filter === 'In progress' && article.progress > 0 && article.progress < 1) ||
      (filter === 'Not started' && article.progress === 0) ||
      (filter === 'Personal' && article.custom);
    return searchMatch && filterMatch;
  });

  return (
    <View style={styles.referenceLibraryPage}>
      <ReferenceHeader
        activePage="library"
        articleCount={articles.length}
        mobile={mobile}
        onShowIntro={onShowIntro}
        onEnterLibrary={onEnterLibrary}
        onTabChange={onTabChange}
        reduceMotion={reduceMotion}
      />
      <View style={[styles.referenceLibraryContent, mobile && styles.referenceLibraryContentMobile]}>
        <View style={styles.referenceLibraryToolbar}>
          <View style={styles.referenceViewToggle}>
            {['wheel', 'list'].map((item) => (
              <ReferenceMotionButton key={item} onPress={() => setView(item)} style={[styles.referenceViewToggleButton, view === item && styles.referenceViewToggleButtonActive]} accessibilityRole="button" accessibilityState={{ selected: view === item }} reduceMotion={reduceMotion}>
                <Text style={[styles.referenceViewToggleText, view === item && styles.referenceViewToggleTextActive]}>{item === 'wheel' ? 'Wheel' : 'List'}</Text>
              </ReferenceMotionButton>
            ))}
          </View>
          <Text style={styles.referenceLibraryCount}>{String(articles.length).padStart(2, '0')} READINGS</Text>
          <ReferenceMotionButton onPress={onAdd} style={styles.referenceAddButton} accessibilityRole="button" reduceMotion={reduceMotion}>
            <Icon name="add" size={16} color="#0A0A0A" />
            <Text style={styles.referenceAddButtonText}>Add a reading</Text>
          </ReferenceMotionButton>
        </View>

        {view === 'wheel' ? (
          <>
            <ReferenceWheel key={`${articles.length}-${articles[0]?.id || 'empty'}`} articles={articles} onOpen={onOpen} reduceMotion={reduceMotion} mobile={mobile} width={width} />
            <View style={[styles.referenceLibraryFootnote, mobile && styles.referenceLibraryFootnoteMobile]}>
              <Text style={styles.referenceLibraryFootnoteLabel}>A PERSONAL READING INDEX</Text>
              <Text style={[styles.referenceLibraryFootnoteBody, mobile && styles.referenceLibraryFootnoteBodyMobile]}>Select a cover to open it. The shelf turns on its own; your reading place stays yours.</Text>
            </View>
          </>
        ) : (
          <>
            <View style={[styles.referenceListTop, mobile && styles.referenceListTopMobile]}>
              <View style={styles.referenceSearchField}>
                <Icon name="search" size={17} color="#A2A29D" />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search titles, authors, or ideas"
                  placeholderTextColor="#888984"
                  style={styles.referenceSearchInput}
                  returnKeyType="search"
                  accessibilityLabel="Search your reading list"
                />
                {!!query && <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search"><Icon name="close-circle" size={17} color="#969791" /></Pressable>}
              </View>
              <View style={styles.referenceFiltersRow}>
                {filters.map((item) => (
                  <ReferenceMotionButton key={item} onPress={() => setFilter(item)} style={[styles.referenceFilterChip, filter === item && styles.referenceFilterChipActive]} accessibilityRole="button" accessibilityState={{ selected: filter === item }} reduceMotion={reduceMotion}>
                    <Text style={[styles.referenceFilterChipText, filter === item && styles.referenceFilterChipTextActive]}>{item}</Text>
                  </ReferenceMotionButton>
                ))}
              </View>
            </View>
            <View style={styles.referenceListHeader}>
              <Text style={styles.referenceListHeaderLabel}>{filtered.length} {filtered.length === 1 ? 'READING' : 'READINGS'}</Text>
              <Text style={styles.referenceListHeaderLabel}>SELECT A TITLE</Text>
            </View>
            {filtered.length > 0 ? (
              <View style={styles.referenceList}>
                {filtered.map((article, index) => (
                  <ReferenceListItem key={article.id} article={article} index={index} onOpen={() => onOpen(article)} reduceMotion={reduceMotion} />
                ))}
              </View>
            ) : (
              <View style={styles.referenceListEmpty}>
                <Text style={styles.referenceListEmptyTitle}>{query ? 'No matching readings' : 'The shelf is waiting.'}</Text>
                <Text style={styles.referenceListEmptyBody}>{query ? 'Try a different title or author.' : 'Add a passage, a chapter, or a thought to begin.'}</Text>
                {!query && <ReferenceMotionButton onPress={onAdd} style={styles.referenceEnterButton} reduceMotion={reduceMotion}><Text style={styles.referenceEnterButtonLabel}>Add a reading</Text><Icon name="arrow-forward" size={17} color="#080808" /></ReferenceMotionButton>}
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
}

function ProgressScreen({ mobile, onOpenLibrary, dailyGoal, articles, activity = [], reduceMotion, onShowIntro, onEnterLibrary, onTabChange }) {
  const now = new Date();
  const week = getActivityWeek(activity, now);
  const lastWeek = getActivityWeek(activity, now, -1);
  const todayKey = localDateKey(now);
  const todayIndex = week.findIndex((day) => day.dateKey === todayKey);
  const totalSeconds = week.reduce((sum, day) => sum + day.seconds, 0);
  const lastWeekSeconds = lastWeek.reduce((sum, day) => sum + day.seconds, 0);
  const activeDays = week.filter((day) => day.seconds > 0).length;
  const maxSeconds = Math.max(60, ...week.map((day) => day.seconds));
  const weeklyGoalMinutes = Math.max(1, dailyGoal) * 7;
  const weeklyGoalSeconds = weeklyGoalMinutes * 60;
  const remainingSeconds = Math.max(0, weeklyGoalSeconds - totalSeconds);
  const goalProgress = Math.min(100, Math.floor((totalSeconds / weeklyGoalSeconds) * 100));
  const goalMessage = totalSeconds === 0
    ? 'Reading time appears here while the reader is playing. Your goal is a guide, not a deadline.'
    : remainingSeconds === 0
      ? 'You’ve met your weekly intention. Take a pause or keep reading—your choice.'
      : `About ${formatMinutePhrase(remainingSeconds)} to meet your intention. The goal is a guide, not a deadline.`;
  const lastWeekLabel = lastWeekSeconds > 0
    ? `LAST WEEK · ${formatMinuteCount(lastWeekSeconds)} MIN`
    : totalSeconds > 0 ? 'YOUR FIRST WEEK' : 'TRACKING STARTS AS YOU READ';
  const metrics = [
    { number: '01', value: String(activeDays), unit: activeDays === 1 ? 'day' : 'days', label: 'READING DAYS', note: 'with time in the reader this week' },
    { number: '02', value: formatMinuteCount(totalSeconds), unit: 'min', label: 'THIS WEEK', note: `${formatMinutePhrase(totalSeconds)} recorded locally` },
    { number: '03', value: String(articles.length), unit: articles.length === 1 ? 'read' : 'reads', label: 'ON YOUR SHELF', note: 'Books, PDFs, and other imports' },
  ];
  return (
    <View style={styles.referenceSecondaryPage}>
      <ReferenceHeader activePage="progress" articleCount={articles.length} mobile={mobile} reduceMotion={reduceMotion} onShowIntro={onShowIntro} onEnterLibrary={onEnterLibrary} onTabChange={onTabChange} />
      <View style={[styles.referenceSecondaryContent, mobile && styles.referenceSecondaryContentMobile]}>
        <View style={[styles.referenceSecondaryMasthead, mobile && styles.referenceSecondaryMastheadMobile]}>
          <View style={styles.referenceSecondaryKickerRow}>
            <Text style={styles.referenceSecondaryIndex}>(03)</Text>
            <Text style={styles.referenceSecondaryKicker}>READING ACTIVITY · V.01</Text>
            {!mobile && <Text style={styles.referenceSecondaryEdition}>STAYS ON THIS DEVICE</Text>}
          </View>
          <Text style={[styles.referenceSecondaryTitle, mobile && styles.referenceSecondaryTitleMobile]}>A little adds up.</Text>
          <Text style={styles.referenceSecondaryDescription}>A clear view of the time you chose to spend reading. No streaks to keep, no finish line.</Text>
        </View>

        <View style={[styles.referenceProgressMetrics, mobile && styles.referenceProgressMetricsMobile]}>
          {metrics.map((metric, index) => (
            <View key={metric.number} style={[styles.referenceProgressMetric, index === metrics.length - 1 && styles.referenceProgressMetricLast, mobile && styles.referenceProgressMetricMobile, mobile && index === metrics.length - 1 && styles.referenceProgressMetricLastMobile]}>
              <Text style={styles.referenceProgressMetricIndex}>({metric.number}) · {metric.label}</Text>
              <Text style={[styles.referenceProgressMetricValue, mobile && styles.referenceProgressMetricValueMobile]}>{metric.value}<Text style={[styles.referenceProgressMetricUnit, mobile && styles.referenceProgressMetricUnitMobile]}> {metric.unit}</Text></Text>
              <Text style={styles.referenceProgressMetricNote}>{metric.note}</Text>
            </View>
          ))}
        </View>

        <View style={[styles.referenceProgressGrid, mobile && styles.referenceProgressGridMobile]}>
          <View style={styles.referenceProgressChartPanel}>
            <View style={styles.referenceProgressSectionHead}>
              <View><Text style={styles.referenceProgressSectionLabel}>(04) ACTIVITY</Text><Text style={styles.referenceProgressSectionTitle}>Minutes this week</Text></View>
              <Text style={styles.referenceProgressSectionMeta}>MON — SUN</Text>
            </View>
            <View style={styles.referenceProgressBars} accessibilityLabel="Reading minutes by day this week">
              {week.map((day, index) => (
                <View
                  key={day.dateKey}
                  style={styles.referenceProgressBarColumn}
                  accessibilityRole="text"
                  accessibilityLabel={`${day.fullLabel}: ${day.seconds ? `${formatMinuteCount(day.seconds)} minute${day.seconds < 120 ? '' : 's'}` : 'no reading time'}`}
                >
                  <Text style={[styles.referenceProgressBarValue, index === todayIndex && styles.referenceProgressBarValueCurrent]}>{formatMinuteCount(day.seconds)}</Text>
                  <View style={styles.referenceProgressBarTrack}>
                    <View style={[styles.referenceProgressBarFill, { height: `${day.seconds ? Math.max(7, (day.seconds / maxSeconds) * 100) : 0}%` }, index === todayIndex && styles.referenceProgressBarFillCurrent]} />
                  </View>
                  <Text style={[styles.referenceProgressBarDay, index === todayIndex && styles.referenceProgressBarDayCurrent]}>{day.label}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.referenceProgressChartFooter, mobile && styles.referenceProgressChartFooterMobile]}>
              <Text style={styles.referenceProgressChartFootnote}>Only time while the reader is playing is counted.</Text>
              <Text style={styles.referenceProgressChartDelta}>{lastWeekLabel}</Text>
            </View>
          </View>

          <View style={[styles.referenceProgressGoalPanel, mobile && styles.referenceProgressGoalPanelMobile]}>
            <Text style={styles.referenceProgressSectionLabel}>(05) YOUR WEEKLY INTENTION</Text>
            <Text style={styles.referenceProgressGoalValue}>{goalProgress}<Text style={styles.referenceProgressGoalPercent}>%</Text></Text>
            <Text style={styles.referenceProgressGoalCaption}>{formatMinuteCount(totalSeconds)} of {weeklyGoalMinutes} minutes</Text>
            <View style={styles.referenceProgressGoalTrack} accessibilityRole="progressbar" accessibilityLabel="Weekly reading intention" accessibilityValue={{ min: 0, max: 100, now: goalProgress }}>
              <View style={[styles.referenceProgressGoalFill, { width: `${goalProgress}%` }]} />
            </View>
            <Text style={styles.referenceProgressGoalBody}>{goalMessage}</Text>
            <ReferenceMotionButton onPress={onOpenLibrary} style={styles.referenceProgressAction} reduceMotion={reduceMotion}>
              <Text style={styles.referenceProgressActionText}>Return to your library</Text>
              <Icon name="arrow-forward" size={16} color="#090909" />
            </ReferenceMotionButton>
          </View>
        </View>

        <View style={[styles.referenceProgressFoot, mobile && styles.referenceProgressFootMobile]}>
          <Text style={styles.referenceProgressFootLabel}>A SMALL MILESTONE</Text>
          <Text style={styles.referenceProgressFootCopy}>{activeDays === 0 ? 'No reading time is recorded this week yet. It will appear here when you read.' : `${activeDays} of 7 days include reading time. This is a private record, not a score.`}</Text>
          <Text style={styles.referenceProgressFootMark}>PACE · LOCAL</Text>
        </View>
      </View>
    </View>
  );
}

function SpeedStepper({ speed, setSpeed, dark = false }) {
  return (
    <View style={[styles.speedStepper, dark && styles.speedStepperDark]}>
      <Pressable onPress={() => setSpeed(Math.max(100, speed - 25))} style={({ pressed }) => [styles.speedStepperButton, dark && styles.speedStepperDarkButton, pressed && styles.pressed]} accessibilityLabel="Decrease speed by 25 words per minute">
        <Icon name="remove" size={15} color={dark ? '#D5DFD4' : '#526A57'} />
      </Pressable>
      <Text style={[styles.speedStepperValue, dark && styles.speedStepperValueDark]}>{speed}<Text style={[styles.speedStepperUnit, dark && styles.speedStepperValueDark]}> WPM</Text></Text>
      <Pressable onPress={() => setSpeed(Math.min(1000, speed + 25))} style={({ pressed }) => [styles.speedStepperButton, dark && styles.speedStepperDarkButton, pressed && styles.pressed]} accessibilityLabel="Increase speed by 25 words per minute">
        <Icon name="add" size={15} color={dark ? '#D5DFD4' : '#526A57'} />
      </Pressable>
    </View>
  );
}

function TextSizeStepper({ scale, setScale, dark = false, label = 'word size' }) {
  const adjust = (delta) => setScale((current) => Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Math.round((current + delta) * 100) / 100)));
  return (
    <View style={[styles.speedStepper, dark && styles.speedStepperDark]}>
      <Pressable onPress={() => adjust(-0.1)} style={({ pressed }) => [styles.speedStepperButton, dark && styles.speedStepperDarkButton, pressed && styles.pressed]} accessibilityLabel={`Decrease ${label}`}>
        <Text style={[styles.textSizeButtonLabel, dark && styles.speedStepperValueDark]}>A−</Text>
      </Pressable>
      <Text style={[styles.speedStepperValue, dark && styles.speedStepperValueDark]}>{Math.round(scale * 100)}%</Text>
      <Pressable onPress={() => adjust(0.1)} style={({ pressed }) => [styles.speedStepperButton, dark && styles.speedStepperDarkButton, pressed && styles.pressed]} accessibilityLabel={`Increase ${label}`}>
        <Text style={[styles.textSizeButtonLabel, dark && styles.speedStepperValueDark]}>A+</Text>
      </Pressable>
    </View>
  );
}

function SettingRow({ icon, title, caption, right }) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingIcon}><Icon name={icon} size={18} color="#56705D" /></View>
      <View style={styles.settingCopy}><Text style={styles.settingTitle}>{title}</Text><Text style={styles.settingCaption}>{caption}</Text></View>
      {right}
    </View>
  );
}

function TypographyModal({ visible, onClose, mobile, reduceMotion, fontId, fontWeight, setFontWeight, fontScale, setFontScale, transcriptFontScale, setTranscriptFontScale, transcriptSpacing, setTranscriptSpacing, previewFontFamily, fontLoadingId, fontLoadError, onSelectFont, onReset }) {
  const [category, setCategory] = useState('all');
  const selectedFont = READER_FONT_BY_ID[fontId] || READER_FONT_BY_ID[DEFAULT_READER_FONT_ID];
  const filteredFonts = category === 'all' ? READER_FONTS : READER_FONTS.filter((font) => font.category === category);
  const spacing = TRANSCRIPT_SPACING_OPTIONS.find((option) => option.id === transcriptSpacing) || TRANSCRIPT_SPACING_OPTIONS[1];
  const categories = [
    { id: 'all', label: 'All 23' },
    { id: 'sans', label: 'Sans' },
    { id: 'serif', label: 'Serif' },
    { id: 'mono', label: 'Mono' },
  ];

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={styles.modalBackdropPressable} onPress={onClose} accessible={false} />
        <View style={[styles.typographyModal, mobile && styles.typographyModalMobile]}>
          <View style={styles.modalHeader}>
            <View style={styles.typographyHeaderCopy}>
              <Text style={styles.modalEyebrow}>MAKE THE WORDS YOURS</Text>
              <Text style={styles.modalTitle}>Text properties</Text>
              <Text style={styles.typographySubtitle}>22 bundled typefaces · Georgia uses your system font</Text>
            </View>
            <Pressable onPress={onClose} style={styles.modalClose} accessibilityRole="button" accessibilityLabel="Close text properties">
              <Icon name="close" size={19} color={COLORS.ink} />
            </Pressable>
          </View>
          <ScrollView style={styles.typographyScroll} contentContainerStyle={styles.typographyScrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.typographyPreview}>
              <Text style={styles.typographyPreviewLabel}>LIVE PREVIEW · {selectedFont.name.toUpperCase()}</Text>
              <Text style={[styles.typographyPreviewSample, { fontFamily: previewFontFamily }, selectedFont.system && { fontWeight: fontWeight === 'bold' ? '700' : '400' }]} numberOfLines={1} adjustsFontSizeToFit>
                A quiet page, at your pace.
              </Text>
              <Text style={styles.typographyPreviewMeta}>{fontWeight === 'bold' ? 'Bold' : 'Regular'} · {Math.round(fontScale * 100)}% word · {spacing.label.toLowerCase()} spacing</Text>
            </View>

            {!!fontLoadingId && <View style={styles.typographyLoading}><ActivityIndicator size="small" color="#526653" /><Text style={styles.typographyLoadingText}>Loading {READER_FONT_BY_ID[fontLoadingId]?.name || 'typeface'}…</Text></View>}
            {!!fontLoadError && <Text style={styles.typographyError}>{fontLoadError}</Text>}

            <View style={styles.typographyPropertySection}>
              <View style={styles.typographyPropertyHeader}><Text style={styles.typographySectionTitle}>RSVP word size</Text><Text style={styles.typographyPropertyValue}>{Math.round(fontScale * 100)}%</Text></View>
              <TextSizeStepper scale={fontScale} setScale={setFontScale} label="RSVP word size" />
            </View>

            <View style={styles.typographyPropertySection}>
              <View style={styles.typographyPropertyHeader}><Text style={styles.typographySectionTitle}>Full text size</Text><Text style={styles.typographyPropertyValue}>{Math.round(transcriptFontScale * 100)}%</Text></View>
              <TextSizeStepper scale={transcriptFontScale} setScale={setTranscriptFontScale} label="full text size" />
            </View>

            <View style={styles.typographyPropertySection}>
              <Text style={styles.typographySectionTitle}>Weight</Text>
              <View style={styles.typographyOptionRow}>
                {[
                  { id: 'regular', label: 'Regular' },
                  { id: 'bold', label: 'Bold' },
                ].map((option) => (
                  <Pressable key={option.id} onPress={() => setFontWeight(option.id)} style={({ pressed }) => [styles.typographyOption, fontWeight === option.id && styles.typographyOptionActive, pressed && styles.pressed]} accessibilityRole="button" accessibilityState={{ selected: fontWeight === option.id }}>
                    <Text style={[styles.typographyOptionText, fontWeight === option.id && styles.typographyOptionTextActive]}>{option.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.typographyPropertySection}>
              <Text style={styles.typographySectionTitle}>Full text line spacing</Text>
              <View style={styles.typographyOptionRow}>
                {TRANSCRIPT_SPACING_OPTIONS.map((option) => (
                  <Pressable key={option.id} onPress={() => setTranscriptSpacing(option.id)} style={({ pressed }) => [styles.typographyOption, transcriptSpacing === option.id && styles.typographyOptionActive, pressed && styles.pressed]} accessibilityRole="button" accessibilityState={{ selected: transcriptSpacing === option.id }}>
                    <Text style={[styles.typographyOptionText, transcriptSpacing === option.id && styles.typographyOptionTextActive]}>{option.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.typographyFontHeader}>
              <Text style={styles.typographySectionTitle}>Font family</Text>
              <Text style={styles.typographySelectedFont}>{selectedFont.name}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typographyCategoryRow}>
              {categories.map((option) => (
                <Pressable key={option.id} onPress={() => setCategory(option.id)} style={[styles.typographyCategory, category === option.id && styles.typographyCategoryActive]} accessibilityRole="button" accessibilityState={{ selected: category === option.id }}>
                  <Text style={[styles.typographyCategoryText, category === option.id && styles.typographyCategoryTextActive]}>{option.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.typographyFontList}>
              {filteredFonts.map((font) => {
                const selected = font.id === fontId;
                return (
                  <Pressable key={font.id} onPress={() => onSelectFont(font.id)} style={({ pressed }) => [styles.typographyFontRow, selected && styles.typographyFontRowSelected, pressed && styles.pressed]} accessibilityRole="radio" accessibilityState={{ selected }}>
                    <View style={styles.typographyFontCopy}>
                      <Text style={[styles.typographyFontName, selected && styles.typographyFontNameSelected]}>{font.name}</Text>
                      <Text style={styles.typographyFontCategory}>{font.system ? 'Serif · system font' : font.category === 'mono' ? 'Monospace' : font.category === 'serif' ? 'Serif' : 'Sans serif'}</Text>
                    </View>
                    {fontLoadingId === font.id ? <ActivityIndicator size="small" color="#526653" /> : selected ? <Icon name="checkmark-circle" size={19} color="#405B47" /> : <Icon name="ellipse-outline" size={19} color="#869186" />}
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.typographyNote}>Color stays contrast-safe. Your chosen typeface and text settings are saved on this device.</Text>
          </ScrollView>
          <View style={styles.typographyFooter}>
            <Pressable onPress={onReset} style={({ pressed }) => [styles.typographyResetButton, pressed && styles.pressed]} accessibilityRole="button">
              <Text style={styles.typographyResetText}>Reset</Text>
            </Pressable>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.typographyDoneButton, pressed && styles.pressed]} accessibilityRole="button">
              <Text style={styles.typographyDoneText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ReferenceSettingRow({ number, title, caption, right, mobile }) {
  return (
    <View style={[styles.referenceSettingRow, mobile && styles.referenceSettingRowMobile]}>
      <Text style={styles.referenceSettingNumber}>({String(number).padStart(2, '0')})</Text>
      <View style={[styles.referenceSettingCopy, mobile && styles.referenceSettingCopyMobile]}>
        <Text style={styles.referenceSettingTitle}>{title}</Text>
        <Text style={styles.referenceSettingCaption}>{caption}</Text>
      </View>
      <View style={[styles.referenceSettingControl, mobile && styles.referenceSettingControlMobile]}>{right}</View>
    </View>
  );
}

function ReferenceSwitch({ value, onChange, reduceMotion, disabled = false, accessibilityLabel }) {
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    position.stopAnimation();
    if (reduceMotion) {
      position.setValue(value ? 1 : 0);
      return undefined;
    }
    const animation = Animated.spring(position, {
      toValue: value ? 1 : 0,
      damping: 18,
      stiffness: 190,
      mass: 0.72,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [position, reduceMotion, value]);
  const offset = position.interpolate({ inputRange: [0, 1], outputRange: [0, 20] });
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} accessibilityState={{ checked: value, disabled }} disabled={disabled} onPress={() => onChange(!value)} style={[styles.referenceSwitch, value && styles.referenceSwitchActive, disabled && styles.referenceSwitchDisabled]}>
      <Animated.View style={[styles.referenceSwitchKnob, value && styles.referenceSwitchKnobActive, { transform: [{ translateX: offset }] }]} />
    </Pressable>
  );
}

function ReferenceSettingStepper({ value, unit, onDecrease, onIncrease, label, reduceMotion }) {
  return (
    <View style={styles.referenceSettingStepper}>
      <ReferenceMotionButton onPress={onDecrease} style={styles.referenceSettingStepperButton} accessibilityLabel={`Decrease ${label}`} reduceMotion={reduceMotion}><Text style={styles.referenceSettingStepperSign}>−</Text></ReferenceMotionButton>
      <Text style={styles.referenceSettingStepperValue}>{value}{!!unit && <Text style={styles.referenceSettingUnit}> {unit}</Text>}</Text>
      <ReferenceMotionButton onPress={onIncrease} style={styles.referenceSettingStepperButton} accessibilityLabel={`Increase ${label}`} reduceMotion={reduceMotion}><Text style={styles.referenceSettingStepperSign}>+</Text></ReferenceMotionButton>
    </View>
  );
}

function SettingsScreen({ mobile, speed, setSpeed, dailyGoal, setDailyGoal, focusHighlight, setFocusHighlight, punctuationPause, setPunctuationPause, fontScale, setFontScale, readerFontName, readerFontWeight, onOpenTypography, reduceMotion, setReduceMotion, systemReduceMotion, onShowIntro, onEnterLibrary, onTabChange, articleCount }) {
  const decreaseFontScale = () => setFontScale((current) => Math.max(FONT_SCALE_MIN, Math.round((current - 0.1) * 100) / 100));
  const increaseFontScale = () => setFontScale((current) => Math.min(FONT_SCALE_MAX, Math.round((current + 0.1) * 100) / 100));
  return (
    <View style={styles.referenceSecondaryPage}>
      <ReferenceHeader activePage="settings" articleCount={articleCount} mobile={mobile} reduceMotion={reduceMotion || systemReduceMotion} onShowIntro={onShowIntro} onEnterLibrary={onEnterLibrary} onTabChange={onTabChange} />
      <View style={[styles.referenceSecondaryContent, mobile && styles.referenceSecondaryContentMobile]}>
        <View style={[styles.referenceSecondaryMasthead, mobile && styles.referenceSecondaryMastheadMobile]}>
          <View style={styles.referenceSecondaryKickerRow}>
            <Text style={styles.referenceSecondaryIndex}>(04)</Text>
            <Text style={styles.referenceSecondaryKicker}>READER SETTINGS · V.01</Text>
            <Text style={styles.referenceSecondaryEdition}>STAYS ON THIS DEVICE</Text>
          </View>
          <Text style={[styles.referenceSecondaryTitle, mobile && styles.referenceSecondaryTitleMobile]}>Set your own pace.</Text>
          <Text style={styles.referenceSecondaryDescription}>Small adjustments for a reading rhythm that feels like yours.</Text>
        </View>

        <View style={styles.referenceSettingsSection}>
          <View style={styles.referenceSettingsSectionHead}>
            <Text style={styles.referenceSettingsSectionIndex}>01 / READING</Text>
            <Text style={styles.referenceSettingsSectionMeta}>PACE & GOALS</Text>
          </View>
          <ReferenceSettingRow
            number="01"
            title="Default reading speed"
            caption="Adjust from 100 to 1,000 words per minute."
            mobile={mobile}
            right={(
              <ReferenceSettingStepper
                value={speed}
                unit="WPM"
                onDecrease={() => setSpeed(Math.max(100, speed - 25))}
                onIncrease={() => setSpeed(Math.min(1000, speed + 25))}
                label="reading speed"
                reduceMotion={reduceMotion || systemReduceMotion}
              />
            )}
          />
          <View style={[styles.referenceSettingsQuickRow, mobile && styles.referenceSettingsQuickRowMobile]}>
            <Text style={styles.referenceSettingsQuickLabel}>QUICK SPEED</Text>
            <View style={styles.referenceSettingsOptions}>
              {SPEEDS.map((value) => (
                <ReferenceMotionButton key={value} onPress={() => setSpeed(value)} style={[styles.referenceSettingsOption, speed === value && styles.referenceSettingsOptionActive]} accessibilityState={{ selected: speed === value }} reduceMotion={reduceMotion || systemReduceMotion}>
                  <Text style={[styles.referenceSettingsOptionText, speed === value && styles.referenceSettingsOptionTextActive]}>{value}</Text>
                </ReferenceMotionButton>
              ))}
            </View>
          </View>
          <ReferenceSettingRow
            number="02"
            title="Daily reading intention"
            caption="A gentle nudge, never a deadline."
            mobile={mobile}
            right={<Text style={styles.referenceSettingValue}>{dailyGoal} MIN / DAY</Text>}
          />
          <View style={[styles.referenceSettingsQuickRow, mobile && styles.referenceSettingsQuickRowMobile]}>
            <Text style={styles.referenceSettingsQuickLabel}>SET A GOAL</Text>
            <View style={styles.referenceSettingsOptions}>
              {[10, 15, 20, 30].map((value) => (
                <ReferenceMotionButton key={value} onPress={() => setDailyGoal(value)} style={[styles.referenceSettingsOption, dailyGoal === value && styles.referenceSettingsOptionActive]} accessibilityState={{ selected: dailyGoal === value }} reduceMotion={reduceMotion || systemReduceMotion}>
                  <Text style={[styles.referenceSettingsOptionText, dailyGoal === value && styles.referenceSettingsOptionTextActive]}>{value} MIN</Text>
                </ReferenceMotionButton>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.referenceSettingsSection}>
          <View style={styles.referenceSettingsSectionHead}>
            <Text style={styles.referenceSettingsSectionIndex}>02 / APPEARANCE</Text>
            <Text style={styles.referenceSettingsSectionMeta}>TYPE & FOCUS</Text>
          </View>
          <ReferenceSettingRow
            number="03"
            title="Text appearance"
            caption={`${readerFontName} · ${readerFontWeight === 'bold' ? 'Bold' : 'Regular'} · 22 offline fonts + Georgia system font`}
            mobile={mobile}
            right={(
              <ReferenceMotionButton onPress={onOpenTypography} style={styles.referenceSettingsEditButton} accessibilityRole="button" accessibilityLabel="Edit reader text appearance" reduceMotion={reduceMotion || systemReduceMotion}>
                <Text style={styles.referenceSettingsEditText}>Edit appearance</Text>
                <Text style={styles.referenceSettingsEditMark}>Aa</Text>
              </ReferenceMotionButton>
            )}
          />
          <ReferenceSettingRow
            number="04"
            title="RSVP word size"
            caption={`Focus word · ${Math.round(fontScale * 100)}% · 75% to 200%`}
            mobile={mobile}
            right={(
              <ReferenceSettingStepper
                value={`${Math.round(fontScale * 100)}%`}
                onDecrease={decreaseFontScale}
                onIncrease={increaseFontScale}
                label="word size"
                reduceMotion={reduceMotion || systemReduceMotion}
              />
            )}
          />
          <ReferenceSettingRow
            number="05"
            title="Focus letter"
            caption="Keep your gaze on the recognition point."
            mobile={mobile}
            right={<ReferenceSwitch value={focusHighlight} onChange={setFocusHighlight} reduceMotion={reduceMotion || systemReduceMotion} accessibilityLabel="Focus letter" />}
          />
          <ReferenceSettingRow
            number="06"
            title="Pause at punctuation"
            caption="Give sentences a little breathing room."
            mobile={mobile}
            right={<ReferenceSwitch value={punctuationPause} onChange={setPunctuationPause} reduceMotion={reduceMotion || systemReduceMotion} accessibilityLabel="Pause at punctuation" />}
          />
        </View>

        <View style={[styles.referenceSettingsSection, styles.referenceSettingsSectionLast]}>
          <View style={styles.referenceSettingsSectionHead}>
            <Text style={styles.referenceSettingsSectionIndex}>03 / MOTION & PRIVACY</Text>
            {!mobile && <Text style={styles.referenceSettingsSectionMeta}>LOCAL BY DESIGN</Text>}
          </View>
          <ReferenceSettingRow
            number="07"
            title="Reduce motion"
            caption={systemReduceMotion ? 'Your system accessibility setting is also active.' : 'Pause the orbit, float, and screen transitions.'}
            mobile={mobile}
            right={<ReferenceSwitch value={reduceMotion || systemReduceMotion} onChange={setReduceMotion} reduceMotion={systemReduceMotion} disabled={systemReduceMotion} accessibilityLabel="Reduce motion" />}
          />
          <View style={[styles.referenceSettingsPrivacy, mobile && styles.referenceSettingsPrivacyMobile]}>
            <Text style={styles.referenceSettingsPrivacyMark}>(08)</Text>
            <View style={styles.referenceSettingsPrivacyCopy}>
              <Text style={styles.referenceSettingsPrivacyTitle}>Your library stays yours.</Text>
              <Text style={styles.referenceSettingsPrivacyBody}>Your readings, activity, and preferences stay on this device.</Text>
            </View>
            <Icon name="lock-closed-outline" size={18} color="#B9BAB4" />
          </View>
        </View>
      </View>
    </View>
  );
}

function Toggle({ value, onChange }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={[styles.toggle, value && styles.toggleActive]}>
      <View style={[styles.toggleKnob, value && styles.toggleKnobActive]} />
    </Pressable>
  );
}

function ReaderScreen({ article, words, wordIndex, onSeek, isPlaying, onTogglePlay, speed, setSpeed, onClose, onFinish, mobile, focusHighlight, punctuationPause, fontScale, setFontScale, readerFontFamily, readerBoldFamily, readerFontWeight, readerFontSystem, transcriptFontScale, transcriptSpacing, onOpenTypography, reduceMotion, bottomInset = 0 }) {
  const [transcriptVisible, setTranscriptVisible] = useState(false);
  const word = words[wordIndex] || 'Ready';
  const progress = words.length > 1 ? wordIndex / (words.length - 1) : 0;
  const remainingMinutes = Math.max(1, Math.ceil(((words.length - wordIndex - 1) / speed) * 60));
  const orpIndex = Math.min(Math.max(0, Math.floor((word.replace(/[^a-zA-Z]/g, '').length - 1) / 3)), Math.max(0, word.length - 1));
  const before = word.slice(0, orpIndex);
  const focus = word[orpIndex] || '';
  const after = word.slice(orpIndex + 1);
  const completed = wordIndex >= words.length - 1;
  const spacingMultiplier = TRANSCRIPT_SPACING_OPTIONS.find((option) => option.id === transcriptSpacing)?.multiplier || 1.6;
  const transcriptTextSize = 15 * transcriptFontScale;
  const transcriptLineHeight = Math.round(transcriptTextSize * spacingMultiplier);
  const stepBack = () => onSeek(Math.max(0, wordIndex - 5));
  const stepForward = () => onSeek(Math.min(words.length - 1, wordIndex + 5));
  const wordFontStyle = {
    fontFamily: readerFontFamily,
    fontSize: (mobile ? 48 : 74) * fontScale,
    ...(readerFontSystem ? { fontWeight: readerFontWeight === 'bold' ? '700' : '400' } : {}),
  };

  return (
    <View style={styles.readerRoot}>
      <View style={[styles.readerTopBar, mobile && styles.readerTopBarMobile]}>
        <Pressable onPress={onClose} style={({ pressed }) => [styles.readerCloseButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Close reader">
          <Icon name="close" size={19} color="#232321" />
        </Pressable>
        <View style={styles.readerTitleCopy}>
          <Text style={styles.readerEyebrow}>RSVP READER</Text>
          <Text style={styles.readerArticleTitle} numberOfLines={1}>{article.title}</Text>
        </View>
        <Pressable onPress={onOpenTypography} style={({ pressed }) => [styles.readerTypographyButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Open text appearance settings">
          <Text style={styles.readerTypographyButtonText}>Aa</Text>
        </Pressable>
        <Pressable onPress={() => setTranscriptVisible(true)} style={({ pressed }) => [styles.transcriptButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Open full text">
          <Icon name="reader-outline" size={17} color="#393A36" />
          {!mobile && <Text style={styles.transcriptButtonText}>Full text</Text>}
        </Pressable>
      </View>

      <View style={[styles.readerBody, mobile && styles.readerBodyMobile]}>
        <View style={[styles.readerStage, mobile && styles.readerStageMobile]}>
          <View style={styles.readerSessionMeta}>
            <View style={styles.readerLiveBadge}><View style={[styles.readerLiveDot, isPlaying && styles.readerLiveDotActive]} /><Text style={styles.readerLiveText}>{isPlaying ? 'PLAYING' : 'PAUSED'}</Text></View>
            <Text style={styles.readerTime}>{remainingMinutes} MIN LEFT</Text>
          </View>
          <View pointerEvents="none" style={styles.focusMarker} />
          <View pointerEvents="none" style={styles.focusMarkerBottom} />
          <View style={styles.readerWordLine}>
            <Text style={[styles.readerWordPart, styles.readerWordBefore, wordFontStyle]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{before}</Text>
            <Text style={[styles.readerWordPart, styles.readerFocusLetter, wordFontStyle, { fontFamily: readerBoldFamily }, readerFontSystem && styles.readerFocusLetterSystem, !focusHighlight && styles.readerFocusLetterHidden]} numberOfLines={1}>{focus}</Text>
            <Text style={[styles.readerWordPart, styles.readerWordAfter, wordFontStyle]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{after}</Text>
          </View>
          <Text style={styles.readerStageHint}>{completed ? 'End of this reading · take a breath' : 'The red letter keeps your place in the word'}</Text>
          <View style={styles.readerStageBottom}>
            <Text style={styles.readerTextSizeLabel}>WORD {String(wordIndex + 1).padStart(2, '0')} / {words.length}</Text>
            <View style={styles.readerTextSizeRow}><Text style={styles.readerTextSizeLabel}>SIZE</Text><TextSizeStepper scale={fontScale} setScale={setFontScale} /></View>
          </View>
        </View>

        <View style={[styles.readerControls, mobile && styles.readerControlsMobile]}>
          <View style={styles.readerProgressMeta}>
            <Text style={styles.readerProgressCount}>{String(wordIndex + 1).padStart(2, '0')} <Text style={styles.readerProgressSlash}>/ {words.length} WORDS</Text></Text>
            <Text style={styles.readerProgressPercent}>{Math.round(progress * 100)}%</Text>
          </View>
          <View style={styles.readerProgressTrack}><View style={[styles.readerProgressFill, { width: `${Math.max(1, progress * 100)}%` }]} /></View>

          <View style={styles.playerControlsRow}>
            <Pressable onPress={stepBack} style={({ pressed }) => [styles.skipButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Back five words">
              <Icon name="play-back" size={18} color="#30312E" />
            </Pressable>
            <Pressable onPress={onTogglePlay} style={({ pressed }) => [styles.playButton, pressed && styles.playButtonPressed]} accessibilityRole="button" accessibilityLabel={isPlaying ? 'Pause reading' : 'Start reading'}>
              <Icon name={isPlaying ? 'pause' : 'play'} size={20} color="#F6F6F3" />
            </Pressable>
            <Pressable onPress={stepForward} style={({ pressed }) => [styles.skipButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Forward five words">
              <Icon name="play-forward" size={18} color="#30312E" />
            </Pressable>
          </View>

          <View style={styles.speedPickerHeader}><Text style={styles.speedPickerLabel}>READING SPEED</Text><Text style={styles.speedPickerCurrent}>{speed} WPM</Text></View>
          <View style={styles.readerSpeedOptions}>
            {SPEEDS.map((value) => (
              <Pressable key={value} onPress={() => setSpeed(value)} style={({ pressed }) => [styles.readerSpeedOption, value === speed && styles.readerSpeedOptionActive, pressed && styles.pressed]} accessibilityRole="button" accessibilityState={{ selected: value === speed }} accessibilityLabel={`${value} words per minute`}>
                <Text style={[styles.readerSpeedText, value === speed && styles.readerSpeedTextActive]}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.readerSpeedStepper}><SpeedStepper speed={speed} setSpeed={setSpeed} /></View>
          {punctuationPause && <Text style={styles.punctuationNote}>Pausing at punctuation</Text>}
        </View>
      </View>

      <View style={[styles.readerFooter, mobile && styles.readerFooterMobile, { height: (mobile ? 57 : 63) + bottomInset, paddingBottom: bottomInset }]}>
        <View style={styles.readerFooterInner}>
          <View style={styles.readerFooterBrand}><BrandMark compact /><Text style={styles.readerFooterLabel}>Read at your rhythm.</Text></View>
          <Pressable onPress={completed ? onFinish : onClose} style={({ pressed }) => [styles.finishButton, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.finishButtonText}>{completed ? 'Finish reading' : 'Save & close'}</Text><Icon name="arrow-forward" size={15} color="#30312E" />
          </Pressable>
        </View>
      </View>

      <Modal visible={transcriptVisible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setTranscriptVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={styles.modalBackdropPressable} onPress={() => setTranscriptVisible(false)} accessible={false} />
          <View style={[styles.transcriptModal, mobile && styles.transcriptModalMobile]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>THE WHOLE STORY</Text><Text style={styles.modalTitle}>{article.title}</Text></View>
              <Pressable onPress={() => setTranscriptVisible(false)} style={styles.modalClose} accessibilityRole="button" accessibilityLabel="Close full text"><Icon name="close" size={19} color={COLORS.ink} /></Pressable>
            </View>
            <ScrollView style={styles.transcriptScroll} showsVerticalScrollIndicator={false}>
              <Text style={[styles.transcriptBody, { fontFamily: readerFontFamily, fontSize: transcriptTextSize, lineHeight: transcriptLineHeight }, readerFontSystem && { fontWeight: readerFontWeight === 'bold' ? '700' : '400' }]}>{article.body}</Text>
            </ScrollView>
            <Text style={styles.transcriptFooter}>Your place is saved when you leave the reader.</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function AddTextModal({ visible, onClose, onAdd, onImport, importing, importError, mobile, reduceMotion }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!visible) {
      setTitle('');
      setBody('');
      setError('');
    }
  }, [visible]);
  const close = () => {
    if (importing) return;
    setError('');
    onClose();
  };
  const submit = () => {
    if (importing) return;
    if (!body.trim()) {
      setError('Paste a little text first — even one paragraph is enough.');
      return;
    }
    onAdd({ title: title.trim() || 'A little something to read', body: body.trim() });
    setTitle('');
    setBody('');
    setError('');
  };

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={close}>
      <View style={styles.modalBackdrop}>
        <Pressable style={styles.modalBackdropPressable} onPress={close} accessible={false} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalKeyboardWrap}>
          <View style={[styles.addModal, mobile && styles.addModalMobile]}>
            <ScrollView style={styles.addModalScroll} contentContainerStyle={styles.addModalScrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>YOUR LIBRARY</Text><Text style={styles.modalTitle}>Add a reading</Text></View>
              <Pressable onPress={close} style={styles.modalClose} accessibilityRole="button" accessibilityLabel="Close add reading dialog"><Icon name="close" size={19} color={COLORS.ink} /></Pressable>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={importing ? 'Importing document' : 'Choose a document to import'} disabled={importing} onPress={() => { setError(''); onImport(); }} style={({ pressed }) => [styles.importFileButton, pressed && !importing && styles.pressed, importing && styles.importFileButtonDisabled]}>
              <View style={styles.importFileIcon}><Icon name="cloud-upload-outline" size={19} color="#45634D" /></View>
              <View style={styles.importFileCopy}>
                <Text style={styles.importFileTitle}>{importing ? 'Reading your document…' : 'Choose a document'}</Text>
                <Text style={styles.importFileSubtitle}>PDF, Word (.docx), EPUB & more</Text>
              </View>
              {importing ? <ActivityIndicator size="small" color="#55745B" /> : <Icon name="chevron-forward" size={17} color="#718272" />}
            </Pressable>
            <Text style={styles.formatSupportText}>PDF · DOCX · EPUB · ODT/ODP/ODS · PPTX/XLSX · text · 40 MB max</Text>
            <Text style={styles.importNote}>Text is extracted; page layout isn’t kept. Scanned PDFs need OCR.</Text>
            {!!importError && <Text accessibilityLiveRegion="polite" style={styles.formError}>{importError}</Text>}
            <View style={styles.orDivider}><View style={styles.orDividerLine} /><Text style={styles.orDividerText}>OR PASTE TEXT</Text><View style={styles.orDividerLine} /></View>
            <Text style={styles.fieldLabel}>TITLE <Text style={styles.fieldOptional}>· OPTIONAL</Text></Text>
            <TextInput value={title} onChangeText={setTitle} placeholder="A name you’ll remember" placeholderTextColor="#69746A" accessibilityLabel="Optional reading title" returnKeyType="done" style={styles.modalInput} />
            <Text style={[styles.fieldLabel, styles.bodyFieldLabel]}>YOUR TEXT</Text>
            <TextInput
              value={body}
              onChangeText={(value) => { setBody(value); if (error) setError(''); }}
              placeholder="Paste an article, a chapter, or a few notes…"
              placeholderTextColor="#69746A"
              multiline
              textAlignVertical="top"
              accessibilityLabel="Text to read"
              style={styles.modalTextArea}
            />
            {!!error && <Text accessibilityLiveRegion="polite" style={styles.formError}>{error}</Text>}
            <View style={styles.modalActions}>
              <Text style={styles.modalHelper}>Saved on this device.</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Add this reading to your library" disabled={importing} onPress={submit} style={({ pressed }) => [styles.modalSubmit, pressed && !importing && styles.pressed, importing && styles.modalSubmitDisabled]}><Text style={styles.modalSubmitText}>Add to library</Text><Icon name="arrow-forward" size={16} color={COLORS.green} /></Pressable>
            </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function AppContent() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [defaultFontsLoaded, defaultFontError] = useFonts(DEFAULT_READER_FONT_ASSETS);
  const mobile = width < 900;
  const narrow = width < 700;
  const [activeTab, setActiveTab] = useState('library');
  const [hasEnteredLibrary, setHasEnteredLibrary] = useState(false);
  const [articles, setArticles] = useState(SAMPLE_ARTICLES);
  const [libraryArrivalId, setLibraryArrivalId] = useState(null);
  const [readingActivity, setReadingActivity] = useState([]);
  const [readerArticle, setReaderArticle] = useState(null);
  const [readingIndex, setReadingIndex] = useState(0);
  const [readingSpeed, setReadingSpeed] = useState(300);
  const [isPlaying, setIsPlaying] = useState(false);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [dailyGoal, setDailyGoal] = useState(15);
  const [focusHighlight, setFocusHighlight] = useState(true);
  const [punctuationPause, setPunctuationPause] = useState(false);
  const [fontScale, setFontScale] = useState(1);
  const [transcriptFontScale, setTranscriptFontScale] = useState(1);
  const [transcriptSpacing, setTranscriptSpacing] = useState('balanced');
  const [readerFontId, setReaderFontId] = useState(DEFAULT_READER_FONT_ID);
  const [readerFontWeight, setReaderFontWeight] = useState('regular');
  const [typographyVisible, setTypographyVisible] = useState(false);
  const [loadedFontIds, setLoadedFontIds] = useState([DEFAULT_READER_FONT_ID]);
  const [fontLoadingId, setFontLoadingId] = useState(null);
  const [fontLoadError, setFontLoadError] = useState('');
  const [reduceMotion, setReduceMotion] = useState(false);
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [documentImporting, setDocumentImporting] = useState(false);
  const [documentImportError, setDocumentImportError] = useState('');
  const selectedReaderFont = READER_FONT_BY_ID[readerFontId] || READER_FONT_BY_ID[DEFAULT_READER_FONT_ID];
  const defaultReaderFont = READER_FONT_BY_ID[DEFAULT_READER_FONT_ID];
  const selectedFontReady = Boolean(defaultFontsLoaded && loadedFontIds.includes(selectedReaderFont.id));
  const activeReaderFont = selectedFontReady ? selectedReaderFont : defaultReaderFont;
  const readerFontFamily = resolveReaderFontFamily(activeReaderFont, readerFontWeight);
  const readerBoldFamily = resolveReaderFontFamily(activeReaderFont, 'bold');
  const readerFontSystem = Boolean(activeReaderFont.system);
  const shouldReduceMotion = reduceMotion || systemReduceMotion;

  useEffect(() => {
    if (!defaultFontsLoaded || loadedFontIds.includes(selectedReaderFont.id)) return undefined;
    let active = true;
    setFontLoadingId(selectedReaderFont.id);
    setFontLoadError('');
    Font.loadAsync(getReaderFontAssets(selectedReaderFont.id))
      .then(() => {
        if (active) setLoadedFontIds((current) => current.includes(selectedReaderFont.id) ? current : [...current, selectedReaderFont.id]);
      })
      .catch(() => {
        if (!active) return;
        setFontLoadError(`Could not load ${selectedReaderFont.name}. The default reading font is still available.`);
        setReaderFontId(DEFAULT_READER_FONT_ID);
      })
      .finally(() => {
        if (active) setFontLoadingId(null);
      });
    return () => { active = false; };
  }, [defaultFontsLoaded, loadedFontIds, selectedReaderFont]);

  useEffect(() => {
    let active = true;
    let subscription;
    const syncSystemMotion = async () => {
      try {
        if (typeof AccessibilityInfo.isReduceMotionEnabled === 'function') {
          const value = await AccessibilityInfo.isReduceMotionEnabled();
          if (active) setSystemReduceMotion(Boolean(value));
        }
      } catch {
        // Some platforms do not expose a reduced-motion setting.
      }
    };
    syncSystemMotion();
    try {
      subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) => setSystemReduceMotion(Boolean(value)));
    } catch {
      // Keep the in-app toggle available when system events are unsupported.
    }
    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const pauseWhenHidden = () => {
        if (document.hidden) setIsPlaying(false);
      };
      document.addEventListener('visibilitychange', pauseWhenHidden);
      return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setIsPlaying(false);
    });
    return () => subscription?.remove?.();
  }, []);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const [savedArticles, savedPreferences, savedActivity] = await Promise.all([
          AsyncStorage.getItem('pace.library.v1'),
          AsyncStorage.getItem('pace.preferences.v1'),
          AsyncStorage.getItem('pace.activity.v1'),
        ]);
        if (!active) return;
        if (savedArticles) {
          const parsed = JSON.parse(savedArticles);
          if (Array.isArray(parsed) && parsed.every((item) => item && typeof item.id === 'string' && typeof item.body === 'string')) {
            setArticles(parsed);
          }
        }
        if (savedActivity) {
          const parsed = JSON.parse(savedActivity);
          if (Array.isArray(parsed)) {
            setReadingActivity(parsed
              .filter((item) => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(item.seconds) && item.seconds > 0)
              .map((item) => ({ date: item.date, seconds: Math.round(item.seconds) })));
          }
        }
        if (savedPreferences) {
          const parsed = JSON.parse(savedPreferences);
          if (Number.isFinite(parsed.readingSpeed)) setReadingSpeed(Math.min(1000, Math.max(100, parsed.readingSpeed)));
          if (Number.isFinite(parsed.dailyGoal)) setDailyGoal(Math.min(30, Math.max(10, parsed.dailyGoal)));
          if (typeof parsed.focusHighlight === 'boolean') setFocusHighlight(parsed.focusHighlight);
          if (typeof parsed.punctuationPause === 'boolean') setPunctuationPause(parsed.punctuationPause);
          if (Number.isFinite(parsed.fontScale)) setFontScale(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, parsed.fontScale)));
          if (Number.isFinite(parsed.transcriptFontScale)) setTranscriptFontScale(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, parsed.transcriptFontScale)));
          if (typeof parsed.readerFontId === 'string' && READER_FONT_BY_ID[parsed.readerFontId]) {
            // Lora was the previous built-in default. Move that old default to Georgia once,
            // while preserving any other saved font choice and all future Georgia/Lora choices.
            const migratedFontId = parsed.readerFontId === 'lora' && parsed.readerFontDefaultVersion !== 1
              ? DEFAULT_READER_FONT_ID
              : parsed.readerFontId;
            setReaderFontId(migratedFontId);
          }
          if (parsed.readerFontWeight === 'regular' || parsed.readerFontWeight === 'bold') setReaderFontWeight(parsed.readerFontWeight);
          if (TRANSCRIPT_SPACING_OPTIONS.some((option) => option.id === parsed.transcriptSpacing)) setTranscriptSpacing(parsed.transcriptSpacing);
          if (typeof parsed.reduceMotion === 'boolean') setReduceMotion(parsed.reduceMotion);
        }
      } catch (error) {
        // If device storage is unavailable or invalid, keep the sample library and defaults.
      } finally {
        if (active) setStorageReady(true);
      }
    };
    restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (storageReady) AsyncStorage.setItem('pace.library.v1', JSON.stringify(articles)).catch(() => {});
  }, [articles, storageReady]);

  useEffect(() => {
    if (storageReady) AsyncStorage.setItem('pace.activity.v1', JSON.stringify(readingActivity)).catch(() => {});
  }, [readingActivity, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    const preferences = { readingSpeed, dailyGoal, focusHighlight, punctuationPause, fontScale, transcriptFontScale, transcriptSpacing, readerFontId, readerFontWeight, readerFontDefaultVersion: 1, reduceMotion };
    AsyncStorage.setItem('pace.preferences.v1', JSON.stringify(preferences)).catch(() => {});
  }, [readingSpeed, dailyGoal, focusHighlight, punctuationPause, fontScale, transcriptFontScale, transcriptSpacing, readerFontId, readerFontWeight, reduceMotion, storageReady]);

  const readerWords = useMemo(() => readerArticle ? readerArticle.body.trim().split(/\s+/).filter(Boolean) : [], [readerArticle]);
  const activeReaderId = readerArticle?.id;

  useEffect(() => {
    if (!activeReaderId || !isPlaying) return undefined;
    let lastRecordedAt = Date.now();
    const recordElapsed = (now) => {
      const seconds = Math.floor((now - lastRecordedAt) / 1000);
      if (seconds < 1) return;
      const increments = splitReadingSeconds(lastRecordedAt, seconds);
      lastRecordedAt += seconds * 1000;
      setReadingActivity((current) => {
        const next = new Map(current.map((item) => [item.date, item.seconds]));
        for (const [date, addedSeconds] of increments) next.set(date, (next.get(date) || 0) + addedSeconds);
        return [...next.entries()]
          .map(([date, total]) => ({ date, seconds: total }))
          .sort((a, b) => a.date.localeCompare(b.date));
      });
    };
    const flushTimer = setInterval(() => recordElapsed(Date.now()), 15000);
    return () => {
      clearInterval(flushTimer);
      recordElapsed(Date.now());
    };
  }, [activeReaderId, isPlaying]);

  useEffect(() => {
    if (!readerArticle || !isPlaying || readerWords.length < 1 || readingIndex >= readerWords.length - 1) return undefined;
    const currentWord = readerWords[readingIndex] || '';
    const punctuationDelay = punctuationPause && /[.!?,;:]$/.test(currentWord) ? 420 : 0;
    const timer = setInterval(() => {
      setReadingIndex((current) => {
        const next = Math.min(readerWords.length - 1, current + 1);
        if (next >= readerWords.length - 1) setIsPlaying(false);
        return next;
      });
    }, 60000 / readingSpeed + punctuationDelay);
    return () => clearInterval(timer);
  }, [readerArticle, readerWords.length, isPlaying, readingSpeed, readingIndex, punctuationPause]);

  const enterLibrary = () => {
    setActiveTab('library');
    setHasEnteredLibrary(true);
  };

  const showIntro = () => setHasEnteredLibrary(false);

  const openReader = (article) => {
    const count = article.body.trim().split(/\s+/).filter(Boolean).length;
    const startIndex = article.progress >= 0.98 ? 0 : Math.min(count - 1, Math.floor((article.progress || 0) * count));
    setReaderArticle(article);
    setReadingIndex(Math.max(0, startIndex));
    setIsPlaying(true);
  };

  const saveAndCloseReader = () => {
    if (readerArticle && readerWords.length) {
      const progress = readingIndex >= readerWords.length - 1 ? 1 : readingIndex / Math.max(1, readerWords.length - 1);
      setArticles((current) => current.map((item) => item.id === readerArticle.id ? { ...item, progress } : item));
    }
    setIsPlaying(false);
    setReaderArticle(null);
  };

  const finishReader = () => {
    if (readerArticle) setArticles((current) => current.map((item) => item.id === readerArticle.id ? { ...item, progress: 1 } : item));
    setIsPlaying(false);
    setReaderArticle(null);
  };

  const addArticle = ({ title, body, sourceType = 'pasted', sourceFormat = '' }) => {
    const wordCount = body.split(/\s+/).filter(Boolean).length;
    const id = `personal-${Date.now()}`;
    const palette = [
      { cover: '#E7E5D7', ink: '#645E43', coverWord: 'YOUR\nWORDS' },
      { cover: '#DFE8EA', ink: '#456671', coverWord: 'FRESH\nPAGES' },
      { cover: '#EEE1E2', ink: '#7B4F54', coverWord: 'A GOOD\nREAD' },
    ];
    const color = palette[articles.length % palette.length];
    const newArticle = {
      id,
      title,
      subtitle: `${wordCount.toLocaleString()} words`,
      author: sourceType === 'import' ? `${(sourceFormat || 'document').toUpperCase()} import` : 'Your text',
      category: 'Personal',
      readTime: Math.max(1, Math.ceil(wordCount / 220)),
      progress: 0,
      custom: true,
      sourceType,
      sourceFormat,
      body,
      ...color,
    };
    setArticles((current) => [newArticle, ...current]);
    setLibraryArrivalId(id);
    setActiveTab('library');
    setHasEnteredLibrary(true);
    setAddModalVisible(false);
    setDocumentImportError('');
  };

  const importDocument = async () => {
    setDocumentImportError('');
    setDocumentImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) throw new Error('No document was selected.');
      const document = await extractDocument(asset);
      addArticle({ title: document.title, body: document.text, sourceType: 'import', sourceFormat: document.extension });
    } catch (error) {
      setDocumentImportError(error?.message || 'We could not read that file. Try another format.');
    } finally {
      setDocumentImporting(false);
    }
  };

  const openTypography = () => setTypographyVisible(true);
  const selectReaderFont = (fontId) => {
    if (!READER_FONT_BY_ID[fontId]) return;
    setFontLoadError('');
    setFontLoadingId(null);
    setReaderFontId(fontId);
  };
  const resetTypography = () => {
    setReaderFontId(DEFAULT_READER_FONT_ID);
    setReaderFontWeight('regular');
    setFontScale(1);
    setTranscriptFontScale(1);
    setTranscriptSpacing('balanced');
    setFontLoadingId(null);
    setFontLoadError('');
  };

  if (!defaultFontsLoaded && !defaultFontError) {
    return (
      <SafeAreaView style={styles.appRoot}>
        <View style={styles.fontLoadingSplash}>
          <ActivityIndicator size="small" color={COLORS.green} />
          <Text style={styles.fontLoadingSplashText}>Preparing your reading space…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const darkReferenceSurface = !readerArticle;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.appRoot, { minHeight: Platform.OS === 'web' ? '100vh' : undefined, backgroundColor: readerArticle ? '#F5F5F2' : (darkReferenceSurface ? '#070707' : COLORS.paper) }]}>
      <StatusBar barStyle={darkReferenceSurface ? 'light-content' : 'dark-content'} backgroundColor={readerArticle ? '#F5F5F2' : (darkReferenceSurface ? '#070707' : COLORS.paper)} />
      {readerArticle ? (
        <GentleTransition transitionKey={readerArticle.id} reduceMotion={shouldReduceMotion} animateOnMount style={{ flex: 1 }}>
        <ReaderScreen
          article={readerArticle}
          words={readerWords}
          wordIndex={readingIndex}
          onSeek={setReadingIndex}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            if (readingIndex >= readerWords.length - 1 && !isPlaying) setReadingIndex(0);
            setIsPlaying((current) => !current);
          }}
          speed={readingSpeed}
          setSpeed={setReadingSpeed}
          onClose={saveAndCloseReader}
          onFinish={finishReader}
          mobile={narrow}
          focusHighlight={focusHighlight}
          punctuationPause={punctuationPause}
          fontScale={fontScale}
          setFontScale={setFontScale}
          readerFontFamily={readerFontFamily}
          readerBoldFamily={readerBoldFamily}
          readerFontWeight={readerFontWeight}
          readerFontSystem={readerFontSystem}
          transcriptFontScale={transcriptFontScale}
          transcriptSpacing={transcriptSpacing}
          onOpenTypography={openTypography}
          reduceMotion={shouldReduceMotion}
          bottomInset={insets.bottom}
        />
        </GentleTransition>
      ) : !hasEnteredLibrary ? (
        <IntroScreen
          articles={articles}
          onEnter={enterLibrary}
          onShowIntro={showIntro}
          onTabChange={(tab) => { setActiveTab(tab); setHasEnteredLibrary(true); }}
          mobile={narrow}
          reduceMotion={shouldReduceMotion}
        />
      ) : (
        <View style={[styles.appLayout, styles.referenceAppLayout]}>
          <View style={[styles.contentArea, styles.referenceContentArea]}>
            <ScrollView
              style={[styles.mainScroll, styles.referenceMainScroll]}
              contentContainerStyle={styles.referenceMainScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <GentleTransition transitionKey={activeTab} reduceMotion={shouldReduceMotion} style={{ width: '100%' }}>
              <View style={[styles.contentInner, styles.referenceContentInner]}>
                {activeTab === 'home' && (
                  <HomeScreen
                    articles={articles}
                    activity={readingActivity}
                    dailyGoal={dailyGoal}
                    readingSpeed={readingSpeed}
                    onOpen={openReader}
                    onAdd={() => setAddModalVisible(true)}
                    onShowLibrary={() => setActiveTab('library')}
                    onSettings={() => setActiveTab('settings')}
                    mobile={mobile}
                    width={width}
                  />
                )}
                {activeTab === 'library' && <LibraryScreen articles={articles} onOpen={openReader} onAdd={() => setAddModalVisible(true)} mobile={narrow} width={width} reduceMotion={shouldReduceMotion} onShowIntro={showIntro} onTabChange={setActiveTab} onEnterLibrary={enterLibrary} arrivalId={libraryArrivalId} />}
                {activeTab === 'progress' && <ProgressScreen mobile={narrow} onOpenLibrary={enterLibrary} dailyGoal={dailyGoal} articles={articles} activity={readingActivity} reduceMotion={shouldReduceMotion} onShowIntro={showIntro} onEnterLibrary={enterLibrary} onTabChange={setActiveTab} />}
                {activeTab === 'settings' && (
                  <SettingsScreen
                    mobile={narrow}
                    speed={readingSpeed}
                    setSpeed={setReadingSpeed}
                    dailyGoal={dailyGoal}
                    setDailyGoal={setDailyGoal}
                    focusHighlight={focusHighlight}
                    setFocusHighlight={setFocusHighlight}
                    punctuationPause={punctuationPause}
                    setPunctuationPause={setPunctuationPause}
                    fontScale={fontScale}
                    setFontScale={setFontScale}
                    readerFontName={selectedReaderFont.name}
                    readerFontWeight={readerFontWeight}
                    onOpenTypography={openTypography}
                    reduceMotion={reduceMotion}
                    setReduceMotion={setReduceMotion}
                    systemReduceMotion={systemReduceMotion}
                    onShowIntro={showIntro}
                    onEnterLibrary={enterLibrary}
                    onTabChange={setActiveTab}
                    articleCount={articles.length}
                  />
                )}
              </View>
              </GentleTransition>
            </ScrollView>
            {mobile && <BottomNavigation activeTab={activeTab} onChange={setActiveTab} bottomInset={insets.bottom} dark />}
          </View>
        </View>
      )}
      <AddTextModal
        visible={addModalVisible}
        onClose={() => { setAddModalVisible(false); setDocumentImportError(''); }}
        onAdd={addArticle}
        onImport={importDocument}
        importing={documentImporting}
        importError={documentImportError}
        mobile={narrow}
        reduceMotion={shouldReduceMotion}
      />
      <TypographyModal
        visible={typographyVisible}
        onClose={() => setTypographyVisible(false)}
        mobile={narrow}
        reduceMotion={shouldReduceMotion}
        fontId={readerFontId}
        fontWeight={readerFontWeight}
        setFontWeight={setReaderFontWeight}
        fontScale={fontScale}
        setFontScale={setFontScale}
        transcriptFontScale={transcriptFontScale}
        setTranscriptFontScale={setTranscriptFontScale}
        transcriptSpacing={transcriptSpacing}
        setTranscriptSpacing={setTranscriptSpacing}
        previewFontFamily={readerFontFamily}
        fontLoadingId={fontLoadingId}
        fontLoadError={fontLoadError}
        onSelectFont={selectReaderFont}
        onReset={resetTypography}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

const styles = {
  appRoot: { flex: 1, backgroundColor: COLORS.paper },
  fontLoadingSplash: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  fontLoadingSplashText: { color: COLORS.muted, fontSize: 14 },
  appLayout: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.paper },
  appLayoutMobile: { flexDirection: 'column' },
  sidebar: { width: 252, backgroundColor: COLORS.green, paddingHorizontal: 22, paddingTop: 31, paddingBottom: 18, justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 33, height: 33, borderRadius: 11, backgroundColor: COLORS.lime, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  brandMarkSmall: { width: 25, height: 25, borderRadius: 9 },
  brandMarkDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: COLORS.green, position: 'absolute', top: 8, right: 8 },
  brandMarkLine: { width: 15, height: 2, borderRadius: 2, backgroundColor: COLORS.green, marginVertical: 2 },
  brandMarkLineShort: { width: 10, alignSelf: 'flex-start', marginLeft: 9 },
  brandName: { color: COLORS.white, fontSize: 23, fontWeight: '700', letterSpacing: -1.1 },
  sidebarSectionLabel: { marginTop: 55, marginBottom: 13, color: '#8D9C90', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  sidebarNav: { gap: 6 },
  sideNavItem: { height: 48, borderRadius: 13, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 13 },
  sideNavItemActive: { backgroundColor: '#263B30' },
  sideNavLabel: { color: '#AAB4AB', fontSize: 14, fontWeight: '500' },
  sideNavLabelActive: { color: COLORS.white, fontWeight: '600' },
  pressed: { opacity: 0.76 },
  sidebarBottom: { gap: 19 },
  sidebarTip: { backgroundColor: '#22372C', borderRadius: 17, paddingHorizontal: 15, paddingTop: 14, paddingBottom: 16 },
  sidebarTipIcon: { width: 29, height: 29, borderRadius: 10, backgroundColor: '#314A3B', justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  sidebarTipEyebrow: { color: '#9FAD9F', fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  sidebarTipTitle: { color: COLORS.white, fontSize: 16, lineHeight: 21, fontWeight: '600', marginTop: 8 },
  sidebarTipBody: { color: '#9FAD9F', fontSize: 11, lineHeight: 16, marginTop: 6 },
  profileRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 17, borderTopWidth: 1, borderTopColor: '#2A3D32', gap: 10 },
  avatar: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#DCE6D9', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#385340', fontSize: 15, fontWeight: '700' },
  profileCopy: { flex: 1 },
  profileName: { color: '#F2F5F0', fontSize: 12, fontWeight: '600' },
  profileCaption: { color: '#8D9C90', fontSize: 11, marginTop: 3 },
  contentArea: { flex: 1, minWidth: 0, backgroundColor: COLORS.paper },
  mainScroll: { flex: 1 },
  mainScrollContent: { flexGrow: 1, alignItems: 'center', paddingTop: 40, paddingBottom: 50, paddingHorizontal: 44 },
  mainScrollContentMobile: { paddingTop: 26, paddingBottom: 28, paddingHorizontal: 20 },
  contentInner: { width: '100%', maxWidth: 1120 },
  contentInnerMobile: { width: '100%' },
  referenceMotionButtonBody: {},
  referenceMotionButtonFocus: { outlineStyle: 'solid', outlineWidth: 2, outlineColor: '#233128', outlineOffset: 2, boxShadow: '0 0 0 4px #F4F4F1' },
  referenceAppLayout: { flexDirection: 'column' },
  referenceContentArea: { backgroundColor: '#070707' },
  referenceMainScroll: { backgroundColor: '#070707' },
  referenceMainScrollContent: { flexGrow: 1, alignItems: 'stretch', paddingTop: 0, paddingBottom: 30, paddingHorizontal: 0 },
  referenceContentInner: { width: '100%', maxWidth: 1500 },
  referenceHeader: { minHeight: 73, width: '100%', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#222222', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 20 },
  referenceHeaderMobile: { minHeight: 64, paddingHorizontal: 16 },
  referenceWordmark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  referenceLogoBox: { width: 34, height: 34, borderWidth: 1, borderColor: '#F4F4F1', borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  referenceLogoLetter: { color: '#F4F4F1', fontSize: 20, lineHeight: 23, fontWeight: '800', letterSpacing: -1.2 },
  referenceBrandCopy: { justifyContent: 'center' },
  referenceBrandName: { color: '#F4F4F1', fontSize: 13, fontWeight: '800', letterSpacing: 1.3 },
  referenceBrandMark: { fontSize: 11, fontWeight: '500' },
  referenceBrandCaption: { color: '#93938F', fontSize: 11, letterSpacing: 1.15, marginTop: 3 },
  referenceHeaderNav: { flexDirection: 'row', alignItems: 'center', gap: 30, height: '100%' },
  referenceNavButton: { minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 2 },
  referenceNavText: { color: '#A2A29E', fontSize: 12, fontWeight: '500' },
  referenceNavTextActive: { color: '#F4F4F1', fontWeight: '700' },
  referenceNavCount: { color: '#9B9B96', fontSize: 11, lineHeight: 14, fontWeight: '500' },
  referenceNavUnderline: { position: 'absolute', bottom: 3, left: 0, right: 0, height: 1, backgroundColor: '#F4F4F1' },
  referenceMobileAction: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 3 },
  referenceMobileActionText: { color: '#F4F4F1', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  referenceIntroScroll: { flex: 1, backgroundColor: '#070707' },
  referenceIntroScrollContent: { flexGrow: 1 },
  referenceIntroScrollContentMobile: { flexGrow: 1 },
  referenceIntroAtmosphere: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  referenceIntroOrbit: { position: 'absolute', width: 640, height: 640, top: '50%', left: '56%', marginTop: -320, marginLeft: -320, borderWidth: 1, borderColor: '#20201F', borderRadius: 320, opacity: 0.78 },
  referenceIntroOrbitMobile: { width: 390, height: 390, top: '46%', left: '62%', marginTop: -195, marginLeft: -195, borderRadius: 195 },
  referenceIntroOrbitDot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: '#777873', opacity: 0.7 },
  referenceIntroOrbitDotTop: { top: -2, left: '50%', marginLeft: -2 },
  referenceIntroOrbitDotRight: { right: -2, top: '50%', marginTop: -2 },
  referenceIntroOrbitDotBottom: { bottom: -2, left: '50%', marginLeft: -2 },
  referenceIntroOrbitDotLeft: { left: -2, top: '50%', marginTop: -2 },
  referenceIntroOrbitMarker: { position: 'absolute', width: 12, height: 12, top: 42, left: '50%', marginLeft: -6, borderWidth: 1, borderColor: '#41413D', borderRadius: 6 },
  referenceIntroOrbitMarkerTop: {},
  referenceIntroHalo: { position: 'absolute', width: 350, height: 350, top: '47%', left: '56%', marginTop: -175, marginLeft: -175, borderWidth: 1, borderColor: '#151515', borderRadius: 175, opacity: 0.75 },
  referenceIntroHaloMobile: { width: 240, height: 240, top: '44%', left: '62%', marginTop: -120, marginLeft: -120, borderRadius: 120 },
  referenceIntroPage: { flex: 1, minHeight: 640, paddingBottom: 16, paddingHorizontal: 0, backgroundColor: '#070707', overflow: 'hidden' },
  referenceIntroPageMobile: { minHeight: 760 },
  referenceIntroWatermarkWrap: { position: 'absolute', top: 72, bottom: 0, left: '28%', right: 0, alignItems: 'center', justifyContent: 'center', opacity: 0.12 },
  referenceIntroWatermark: { color: '#888984', fontSize: 580, lineHeight: 610, fontWeight: '800', letterSpacing: -45 },
  referenceIntroWatermarkMobile: { fontSize: 410, lineHeight: 440 },
  referenceIntroBody: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 25, paddingTop: 38, paddingBottom: 26, minHeight: 560 },
  referenceIntroBodyMobile: { paddingHorizontal: 18, paddingTop: 31, paddingBottom: 24, minHeight: 680 },
  referenceIntroLeadRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, minHeight: 94 },
  referenceIntroLeadRowMobile: { minHeight: 104, gap: 11 },
  referenceIntroIndex: { color: '#BEBEB9', fontSize: 12, fontWeight: '600', marginTop: 2 },
  referenceIntroLeadCopy: { maxWidth: 470, flex: 1 },
  referenceIntroKicker: { color: '#A3A39E', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 9 },
  referenceIntroLead: { color: '#F2F2EF', fontSize: 18, lineHeight: 22, fontWeight: '500', letterSpacing: -0.3 },
  referenceIntroLeadMobile: { fontSize: 17, lineHeight: 22 },
  referenceIntroEditionNote: { color: '#8D8E89', fontSize: 11, letterSpacing: 1.4, marginLeft: 'auto', marginTop: 2 },
  referenceIntroEditionRow: { minHeight: 180, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: '#1C1C1C', borderBottomWidth: 1, borderBottomColor: '#1C1C1C', paddingVertical: 13 },
  referenceIntroEditionRowMobile: { minHeight: 146, gap: 4 },
  referenceIntroEditionWord: { color: '#F4F4F1', fontSize: 78, lineHeight: 88, fontWeight: '800', letterSpacing: -6, flexShrink: 1 },
  referenceIntroEditionWordMobile: { fontSize: 43, lineHeight: 51, letterSpacing: -3.2 },
  referenceIntroSup: { color: '#F4F4F1', fontSize: 19, lineHeight: 24, fontWeight: '400', letterSpacing: 0 },
  referenceIntroEditionVersion: { color: '#F4F4F1', fontSize: 70, lineHeight: 78, fontWeight: '700', letterSpacing: -4.5, flexShrink: 1 },
  referenceIntroEditionVersionMobile: { fontSize: 38, lineHeight: 45, letterSpacing: -2.5 },
  referenceIntroEditionYear: { color: '#F4F4F1', fontSize: 57, lineHeight: 68, fontWeight: '600', letterSpacing: -3, flexShrink: 0 },
  referenceIntroEditionYearMobile: { fontSize: 29, lineHeight: 36, letterSpacing: -1.4 },
  referenceIntroFooter: { minHeight: 145, flexDirection: 'row', alignItems: 'flex-end', gap: 25 },
  referenceIntroFooterMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 24, paddingTop: 6 },
  referenceIntroCollection: { width: 190, paddingBottom: 2 },
  referenceIntroFooterLabel: { color: '#A4A49F', fontSize: 11, fontWeight: '700', letterSpacing: 1.3, marginBottom: 9 },
  referenceIntroCollectionCount: { color: '#F1F1EE', fontSize: 11, fontWeight: '700', marginBottom: 5 },
  referenceIntroCategory: { color: '#C0C0BB', fontSize: 11, lineHeight: 15 },
  referenceIntroDescriptionBlock: { maxWidth: 410, flex: 1, paddingBottom: 2 },
  referenceIntroDescription: { color: '#D0D0CB', fontSize: 12, lineHeight: 17 },
  referenceEnterButton: { minWidth: 172, minHeight: 48, alignSelf: 'flex-end', backgroundColor: '#F2F2EF', paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 17, borderRadius: 5 },
  referenceEnterButtonLabel: { color: '#080808', fontSize: 12, fontWeight: '700' },
  referenceIntroBottomRule: { height: 1, marginHorizontal: 25, backgroundColor: '#252525' },
  referenceLibraryPage: { flex: 1, backgroundColor: '#070707' },
  referenceLibraryContent: { width: '100%', maxWidth: 1440, alignSelf: 'center', paddingHorizontal: 30, paddingTop: 14, paddingBottom: 45 },
  referenceLibraryContentMobile: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 },
  referenceSecondaryPage: { width: '100%', backgroundColor: '#070707' },
  referenceSecondaryContent: { width: '100%', maxWidth: 1440, alignSelf: 'center', paddingHorizontal: 30, paddingTop: 42, paddingBottom: 58 },
  referenceSecondaryContentMobile: { paddingHorizontal: 17, paddingTop: 29, paddingBottom: 40 },
  referenceSecondaryMasthead: { paddingBottom: 27, borderBottomWidth: 1, borderBottomColor: '#292929' },
  referenceSecondaryMastheadMobile: { paddingBottom: 23 },
  referenceSecondaryKickerRow: { minHeight: 23, flexDirection: 'row', alignItems: 'center', gap: 13 },
  referenceSecondaryIndex: { color: '#C3C4BE', fontSize: 11, fontWeight: '700' },
  referenceSecondaryKicker: { color: '#A5A69F', flex: 1, fontSize: 11, fontWeight: '700', letterSpacing: 1.35 },
  referenceSecondaryEdition: { color: '#8F908A', fontSize: 11, fontWeight: '600', letterSpacing: 1.1 },
  referenceSecondaryTitle: { color: '#F4F4F1', fontSize: 58, lineHeight: 60, fontWeight: '700', letterSpacing: -2.8, marginTop: 32 },
  referenceSecondaryTitleMobile: { fontSize: 38, lineHeight: 42, letterSpacing: -1.8, marginTop: 25 },
  referenceSecondaryDescription: { maxWidth: 540, color: '#C2C3BD', fontSize: 12, lineHeight: 18, marginTop: 11 },
  referenceProgressMetrics: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#292929', marginTop: 3 },
  referenceProgressMetricsMobile: { flexWrap: 'wrap' },
  referenceProgressMetric: { flex: 1, minWidth: 150, paddingTop: 21, paddingBottom: 23, paddingRight: 17, borderRightWidth: 1, borderRightColor: '#292929' },
  referenceProgressMetricLast: { borderRightWidth: 0, paddingLeft: 20 },
  referenceProgressMetricMobile: { minWidth: 0, paddingTop: 17, paddingBottom: 18, paddingHorizontal: 8 },
  referenceProgressMetricLastMobile: { paddingLeft: 8, paddingRight: 0 },
  referenceProgressMetricIndex: { color: '#A6A7A1', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  referenceProgressMetricValue: { color: '#F4F4F1', fontSize: 46, lineHeight: 52, fontWeight: '700', letterSpacing: -2, marginTop: 12 },
  referenceProgressMetricValueMobile: { fontSize: 34, lineHeight: 40, letterSpacing: -1.1 },
  referenceProgressMetricUnit: { color: '#B8B9B3', fontSize: 14, fontWeight: '500', letterSpacing: -0.2 },
  referenceProgressMetricUnitMobile: { fontSize: 12, letterSpacing: 0 },
  referenceProgressMetricNote: { color: '#A7A8A2', fontSize: 12, lineHeight: 17, marginTop: 7 },
  referenceProgressGrid: { flexDirection: 'row', gap: 28, marginTop: 28 },
  referenceProgressGridMobile: { flexDirection: 'column', gap: 26, marginTop: 24 },
  referenceProgressChartPanel: { flex: 1, minWidth: 0 },
  referenceProgressSectionHead: { minHeight: 54, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 15 },
  referenceProgressSectionLabel: { color: '#A5A69F', fontSize: 11, fontWeight: '700', letterSpacing: 1.25 },
  referenceProgressSectionTitle: { color: '#F1F1EE', fontSize: 18, fontWeight: '600', letterSpacing: -0.3, marginTop: 6 },
  referenceProgressSectionMeta: { color: '#9A9B95', fontSize: 11, fontWeight: '600', letterSpacing: 1, marginTop: 2 },
  referenceProgressBars: { height: 184, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', gap: 9, paddingTop: 18, borderBottomWidth: 1, borderBottomColor: '#30302D' },
  referenceProgressBarColumn: { flex: 1, height: 145, maxWidth: 58, alignItems: 'center', justifyContent: 'flex-end' },
  referenceProgressBarValue: { color: '#A2A39D', fontSize: 11, fontWeight: '600', marginBottom: 6 },
  referenceProgressBarValueCurrent: { color: '#F4F4F1' },
  referenceProgressBarTrack: { width: 18, height: 104, justifyContent: 'flex-end', backgroundColor: '#171717', overflow: 'hidden', borderRadius: 2 },
  referenceProgressBarFill: { width: '100%', backgroundColor: '#777873', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  referenceProgressBarFillCurrent: { backgroundColor: '#F1F1EE' },
  referenceProgressBarDay: { color: '#92938D', fontSize: 11, fontWeight: '600', marginTop: 8 },
  referenceProgressBarDayCurrent: { color: '#F4F4F1', fontWeight: '800' },
  referenceProgressChartFooter: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  referenceProgressChartFooterMobile: { minHeight: 0, alignItems: 'flex-start', flexDirection: 'column', gap: 6, paddingTop: 10, paddingBottom: 8 },
  referenceProgressChartFootnote: { color: '#A5A69F', fontSize: 11 },
  referenceProgressChartDelta: { color: '#D0D1CB', fontSize: 11, fontWeight: '700', letterSpacing: 0.85 },
  referenceProgressGoalPanel: { width: 300, borderLeftWidth: 1, borderLeftColor: '#292929', paddingLeft: 25, paddingTop: 1 },
  referenceProgressGoalPanelMobile: { width: '100%', borderLeftWidth: 0, borderTopWidth: 1, borderTopColor: '#292929', paddingLeft: 0, paddingTop: 20 },
  referenceProgressGoalValue: { color: '#F4F4F1', fontSize: 65, lineHeight: 72, fontWeight: '700', letterSpacing: -3, marginTop: 13 },
  referenceProgressGoalPercent: { color: '#B8B9B3', fontSize: 27, fontWeight: '500', letterSpacing: -1 },
  referenceProgressGoalCaption: { color: '#C0C1BB', fontSize: 11, marginTop: 2 },
  referenceProgressGoalTrack: { height: 3, backgroundColor: '#282825', marginTop: 18, overflow: 'hidden' },
  referenceProgressGoalFill: { height: '100%', backgroundColor: '#F1F1EE' },
  referenceProgressGoalBody: { color: '#AEB0A9', fontSize: 12, lineHeight: 18, marginTop: 15, maxWidth: 275 },
  referenceProgressAction: { minHeight: 39, marginTop: 19, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: '#F1F1EE', borderRadius: 5 },
  referenceProgressActionText: { color: '#101010', fontSize: 11, fontWeight: '700' },
  referenceProgressFoot: { minHeight: 65, marginTop: 31, paddingTop: 17, borderTopWidth: 1, borderTopColor: '#292929', flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  referenceProgressFootMobile: { flexDirection: 'column', gap: 8, minHeight: 90 },
  referenceProgressFootLabel: { color: '#B5B6B0', fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  referenceProgressFootCopy: { flex: 1, color: '#C2C3BD', fontSize: 12, lineHeight: 18 },
  referenceProgressFootMark: { color: '#989993', fontSize: 11, fontWeight: '600', letterSpacing: 0.9 },
  referenceSettingsSection: { marginTop: 27, borderBottomWidth: 1, borderBottomColor: '#292929' },
  referenceSettingsSectionLast: { marginBottom: 14 },
  referenceSettingsSectionHead: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#292929' },
  referenceSettingsSectionIndex: { color: '#B5B6B0', fontSize: 11, fontWeight: '700', letterSpacing: 1.15 },
  referenceSettingsSectionMeta: { color: '#90918B', fontSize: 11, fontWeight: '600', letterSpacing: 1 },
  referenceSettingRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 15, borderBottomWidth: 1, borderBottomColor: '#242424', paddingVertical: 15 },
  referenceSettingRowMobile: { minHeight: 0, alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 16 },
  referenceSettingNumber: { width: 30, color: '#8F908A', fontSize: 11, fontWeight: '600' },
  referenceSettingCopy: { flex: 1, minWidth: 0 },
  referenceSettingCopyMobile: { minWidth: 130 },
  referenceSettingTitle: { color: '#F1F1EE', fontSize: 12, fontWeight: '600' },
  referenceSettingCaption: { color: '#A8A9A3', fontSize: 12, lineHeight: 17, marginTop: 4 },
  referenceSettingControl: { minWidth: 185, alignItems: 'flex-end', justifyContent: 'center' },
  referenceSettingControlMobile: { alignSelf: 'center', minWidth: 0, maxWidth: '100%', marginLeft: 'auto' },
  referenceSettingsQuickRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 9, paddingLeft: 45, borderBottomWidth: 1, borderBottomColor: '#242424' },
  referenceSettingsQuickRowMobile: { alignItems: 'flex-start', flexDirection: 'column', paddingLeft: 0, gap: 10 },
  referenceSettingsQuickLabel: { color: '#969792', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  referenceSettingsOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  referenceSettingsOption: { minHeight: 30, minWidth: 51, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#3A3A37', borderRadius: 4 },
  referenceSettingsOptionActive: { backgroundColor: '#F1F1EE', borderColor: '#F1F1EE' },
  referenceSettingsOptionText: { color: '#B0B1AB', fontSize: 11, fontWeight: '700' },
  referenceSettingsOptionTextActive: { color: '#111111' },
  referenceSettingValue: { color: '#F2F2EF', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  referenceSettingStepper: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 9 },
  referenceSettingStepperButton: { width: 34, height: 32, borderWidth: 1, borderColor: '#444440', borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  referenceSettingStepperSign: { color: '#F1F1EE', fontSize: 15, lineHeight: 18, fontWeight: '500' },
  referenceSettingStepperValue: { color: '#F4F4F1', minWidth: 64, textAlign: 'center', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  referenceSettingUnit: { color: '#A9AAA4', fontSize: 11, fontWeight: '600' },
  referenceSwitch: { width: 48, height: 26, borderWidth: 1, borderColor: '#595A55', borderRadius: 4, padding: 3, justifyContent: 'center' },
  referenceSwitchActive: { backgroundColor: '#EFEFEC', borderColor: '#EFEFEC' },
  referenceSwitchDisabled: { opacity: 0.7 },
  referenceSwitchKnob: { width: 17, height: 17, backgroundColor: '#91928C', borderRadius: 3 },
  referenceSwitchKnobActive: { backgroundColor: '#151515' },
  referenceSettingsEditButton: { minHeight: 38, minWidth: 153, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 13, paddingHorizontal: 10, backgroundColor: '#F1F1EE', borderRadius: 4 },
  referenceSettingsEditText: { color: '#111111', fontSize: 11, fontWeight: '700' },
  referenceSettingsEditMark: { color: '#111111', fontSize: 12, fontWeight: '700' },
  referenceSettingsPrivacy: { minHeight: 75, flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#292929', paddingVertical: 15 },
  referenceSettingsPrivacyMobile: { gap: 10 },
  referenceSettingsPrivacyMark: { color: '#A2A39D', width: 30, fontSize: 11, fontWeight: '600' },
  referenceSettingsPrivacyCopy: { flex: 1 },
  referenceSettingsPrivacyTitle: { color: '#F0F0ED', fontSize: 11, fontWeight: '700' },
  referenceSettingsPrivacyBody: { color: '#A8A9A3', fontSize: 12, lineHeight: 17, marginTop: 4 },
  referenceLibraryToolbar: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: '#222222' },
  referenceViewToggle: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  referenceViewToggleButton: { minHeight: 34, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: 'transparent' },
  referenceViewToggleButtonActive: { borderBottomColor: '#F4F4F1' },
  referenceViewToggleText: { color: '#999A95', fontSize: 12, fontWeight: '500' },
  referenceViewToggleTextActive: { color: '#F4F4F1' },
  referenceLibraryCount: { color: '#9C9D98', flex: 1, textAlign: 'center', fontSize: 11, letterSpacing: 1.4, fontWeight: '600' },
  referenceAddButton: { height: 32, paddingHorizontal: 10, backgroundColor: '#F1F1EE', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 4 },
  referenceAddButtonText: { color: '#101010', fontSize: 11, fontWeight: '700' },
  referenceWheelStage: { width: '100%', height: 540, position: 'relative', overflow: 'hidden', alignItems: 'center', backgroundColor: '#070707' },
  referenceWheelStageMobile: { height: 430 },
  referenceWheelBackdrop: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  referenceWheelOrbit: { position: 'absolute', width: '112%', height: 780, top: -255, left: '-6%', borderRadius: 390, backgroundColor: '#191919' },
  referenceWheelOrbitMobile: { width: '148%', height: 480, top: -170, left: '-24%', borderRadius: 240 },
  referenceWheelOrbitSpinner: { position: 'absolute', width: '112%', height: 780, top: -255, left: '-6%', borderWidth: 1, borderColor: '#292929', borderRadius: 390 },
  referenceWheelOrbitSpinnerMobile: { width: '148%', height: 480, top: -170, left: '-24%', borderRadius: 240 },
  referenceWheelOrbitDot: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: '#555650' },
  referenceWheelOrbitDotTop: { top: 36, left: '50%', marginLeft: -3 },
  referenceWheelOrbitDotRight: { right: '11%', top: '50%', marginTop: -3 },
  referenceWheelOrbitDotBottom: { bottom: 36, left: '50%', marginLeft: -3 },
  referenceWheelOrbitDotLeft: { left: '11%', top: '50%', marginTop: -3 },
  referenceWheelCore: { position: 'absolute', width: '57%', height: 760, top: -240, left: '21.5%', borderRadius: 380, backgroundColor: '#070707' },
  referenceWheelCoreMobile: { width: '80%', height: 500, top: -132, left: '10%', borderRadius: 250 },
  referenceWheelAxis: { position: 'absolute', width: 1, top: 0, bottom: 0, left: '50%', backgroundColor: '#191919' },
  referenceWheelTopMeta: { position: 'absolute', top: 33, left: 24, right: 24, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', zIndex: 31 },
  referenceWheelIndex: { color: '#F4F4F1', fontSize: 37, lineHeight: 42, fontWeight: '700', letterSpacing: -1.4 },
  referenceWheelMeta: { flexShrink: 1, color: '#C2C2BD', fontSize: 11, fontWeight: '600', letterSpacing: 1.1, marginTop: 11, textAlign: 'right' },
  referenceWheelTopActions: { maxWidth: '90%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  referenceWheelTopActionsMobile: { gap: 7 },
  referenceWheelAutoButton: { minHeight: 34, minWidth: 78, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderColor: '#484844', borderRadius: 4 },
  referenceWheelAutoButtonActive: { backgroundColor: '#20201E' },
  referenceWheelAutoButtonDisabled: { opacity: 0.62 },
  referenceWheelAutoButtonText: { color: '#F1F1EE', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  referenceWheelOrbitBook: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  referenceWheelOrbitButtonWrap: { width: '100%', height: '100%' },
  referenceWheelOrbitPressable: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  referenceWheelTitleOverlay: { position: 'absolute', left: '24%', right: '20%', top: 174, zIndex: 35, padding: 0 },
  referenceWheelAuthor: { color: '#C1C1BC', fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 7, textTransform: 'uppercase' },
  referenceWheelAuthorMobile: { textAlign: 'center', fontSize: 11, letterSpacing: 1 },
  referenceWheelTitle: { color: '#F4F4F1', fontSize: 48, lineHeight: 49, fontWeight: '700', letterSpacing: -2 },
  referenceWheelMobileDetails: { position: 'absolute', left: 20, right: 20, top: 215, zIndex: 35, alignItems: 'center' },
  referenceWheelCaptionIncoming: { position: 'absolute', top: 0, left: 0, right: 0 },
  referenceWheelTitleMobile: { color: '#F4F4F1', fontSize: 23, lineHeight: 26, fontWeight: '700', textAlign: 'center', letterSpacing: -0.65 },
  referenceWheelControls: { position: 'absolute', left: 0, right: 0, bottom: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 17, zIndex: 50 },
  referenceWheelControlsMobile: { bottom: 8, gap: 8 },
  referenceWheelArrow: { width: 36, height: 36, borderWidth: 1, borderColor: '#484844', borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  referenceWheelControlLabel: { minWidth: 79, alignItems: 'center' },
  referenceWheelControlCount: { color: '#F0F0ED', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  referenceWheelControlHint: { color: '#8E8F8A', fontSize: 11, fontWeight: '600', letterSpacing: 1.1, marginTop: 4 },
  referenceWheelReadButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 12, backgroundColor: '#F4F4F1', borderRadius: 4 },
  referenceWheelReadButtonText: { color: '#090909', fontSize: 11, fontWeight: '700' },
  referenceWheelEmpty: { minHeight: 300, alignItems: 'center', justifyContent: 'center' },
  referenceWheelEmptyText: { color: '#D1D1CC', fontSize: 15, fontFamily: 'Georgia' },
  referenceLibraryFootnote: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 18, borderTopWidth: 1, borderTopColor: '#252525', paddingTop: 13 },
  referenceLibraryFootnoteMobile: { minHeight: 0, alignItems: 'flex-start', flexDirection: 'column', gap: 8, paddingTop: 14 },
  referenceLibraryFootnoteBodyMobile: { maxWidth: '100%', textAlign: 'left' },
  referenceLibraryFootnoteLabel: { color: '#B6B6B0', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  referenceLibraryFootnoteBody: { color: '#90918C', fontSize: 11, lineHeight: 15, textAlign: 'right', maxWidth: 390 },
  referenceListTop: { paddingTop: 24, paddingBottom: 19, borderBottomWidth: 1, borderBottomColor: '#292929' },
  referenceListTopMobile: { paddingTop: 17 },
  referenceSearchField: { minHeight: 42, maxWidth: 600, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: '#30302D', backgroundColor: '#101010', borderRadius: 4 },
  referenceSearchInput: { flex: 1, minWidth: 0, color: '#F1F1ED', fontSize: 12, paddingVertical: 8 },
  referenceFiltersRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  referenceFilterChip: { minHeight: 29, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderColor: '#343431', borderRadius: 4 },
  referenceFilterChipActive: { backgroundColor: '#EFEFEC', borderColor: '#EFEFEC' },
  referenceFilterChipText: { color: '#ACADA7', fontSize: 11, fontWeight: '600' },
  referenceFilterChipTextActive: { color: '#111111' },
  referenceListHeader: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#353531' },
  referenceListHeaderLabel: { color: '#A5A69F', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  referenceList: { width: '100%' },
  referenceListItem: { minHeight: 100, flexDirection: 'row', alignItems: 'center', gap: 17, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#242424' },
  referenceListNumber: { color: '#92938D', width: 30, fontSize: 11, fontWeight: '600' },
  referenceListCopy: { flex: 1, minWidth: 0 },
  referenceListCategory: { color: '#9B9C96', fontSize: 11, fontWeight: '700', letterSpacing: 1.15 },
  referenceListTitle: { color: '#F2F2EF', fontSize: 18, fontWeight: '600', letterSpacing: -0.4, marginTop: 4 },
  referenceListSubtitle: { color: '#A8A9A3', fontSize: 11, marginTop: 5 },
  referenceListProgressWrap: { width: 44, alignItems: 'flex-end', gap: 5 },
  referenceListProgressText: { color: '#D3D3CE', fontSize: 11, fontWeight: '600' },
  referenceListEmpty: { minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 10 },
  referenceListEmptyTitle: { color: '#F4F4F1', fontSize: 22, fontFamily: 'Georgia' },
  referenceListEmptyBody: { color: '#B3B4AE', fontSize: 12, textAlign: 'center' },
  referenceBookFrame: { width: 182, height: 252, padding: 9, backgroundColor: '#F0EFEC', borderRadius: 5, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  referenceBookFrameMini: { width: 46, height: 66, padding: 3, borderRadius: 3, shadowOpacity: 0.13, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  referenceBookFrameSide: { width: 154, height: 214, padding: 7 },
  referenceBookFrameMobile: { width: 138, height: 190, padding: 7 },
  referenceBookFrameSideMobile: { width: 102, height: 142, padding: 5 },
  referenceBookFrameGallery: { width: 212, height: 286, padding: 10, backgroundColor: '#F2F1ED', borderRadius: 4, shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 14 }, elevation: 9 },
  referenceBookFrameGalleryMobile: { width: 132, height: 176, padding: 6, borderRadius: 3, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  referenceBookCover: { flex: 1, padding: 12, justifyContent: 'space-between', overflow: 'hidden', position: 'relative', borderRadius: 3 },
  referenceBookCoverMini: { padding: 3, borderRadius: 2 },
  referenceBookTitleBlockMini: { maxWidth: '100%' },
  referenceBookMiniImprint: { fontSize: 11, lineHeight: 13, fontWeight: '800', letterSpacing: 0.25, textTransform: 'uppercase' },
  referenceBookCoverGallery: { padding: 13, borderRadius: 2 },
  referenceBookSun: { position: 'absolute', width: 92, height: 92, borderRadius: 46, top: -28, right: -19, opacity: 0.15 },
  referenceBookSunMini: { width: 28, height: 28, borderRadius: 14, top: -8, right: -7 },
  referenceBookShape: { position: 'absolute', width: 56, height: 100, bottom: -26, right: -12, opacity: 0.09, transform: [{ rotate: '34deg' }] },
  referenceBookShapeMini: { width: 17, height: 31, bottom: -8, right: -3 },
  referenceBookTopLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 1 },
  referenceBookCategory: { maxWidth: '78%', fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  referenceBookCategoryGallery: { fontSize: 11, letterSpacing: 1 },
  referenceBookNumber: { fontSize: 11, fontWeight: '700' },
  referenceBookNumberGallery: { fontSize: 11, letterSpacing: 0.5 },
  referenceBookTitleBlock: { flex: 1, justifyContent: 'center', maxWidth: '97%', zIndex: 1 },
  referenceBookTitleBlockGallery: { justifyContent: 'flex-end', paddingBottom: 1 },
  referenceBookCoverWord: { fontSize: 24, lineHeight: 25, fontWeight: '800', letterSpacing: -1.1, textTransform: 'uppercase', marginBottom: 9 },
  referenceBookCoverWordMobile: { fontSize: 14, lineHeight: 15, letterSpacing: -0.35, marginBottom: 5 },
  referenceBookTitle: { fontFamily: 'Georgia', fontSize: 16, lineHeight: 18, fontWeight: '700', letterSpacing: -0.4 },
  referenceBookTitleMobile: { fontSize: 12, lineHeight: 13.5 },
  referenceBookTitleSide: { fontSize: 12, lineHeight: 14 },
  referenceBookTitleSideMobile: { fontSize: 11, lineHeight: 13 },
  referenceBookTitleGallery: { fontSize: 17, lineHeight: 19, letterSpacing: -0.45 },
  referenceBookTitleGalleryMobile: { fontSize: 12, lineHeight: 14, letterSpacing: -0.15 },
  referenceBookSubtitle: { fontSize: 11, lineHeight: 14, fontWeight: '500', marginTop: 5 },
  referenceBookSubtitleSide: { fontSize: 11, lineHeight: 14 },
  referenceBookSubtitleSideMobile: { fontSize: 11, lineHeight: 14 },
  referenceBookSubtitleGallery: { fontSize: 11, lineHeight: 14, marginTop: 5 },
  referenceBookSubtitleGalleryMobile: { fontSize: 11, lineHeight: 14, marginTop: 3 },
  referenceBookBottomLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, zIndex: 1 },
  referenceBookAuthor: { maxWidth: '78%', fontSize: 11, fontWeight: '700', letterSpacing: 0.25 },
  referenceBookAuthorGallery: { maxWidth: '80%', fontSize: 11, letterSpacing: 0.2 },
  referenceBookRule: { width: 18, height: 2, opacity: 0.65 },
  bottomNav: { height: 72, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.line, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingHorizontal: 10, paddingBottom: Platform.OS === 'ios' ? 8 : 2 },
  bottomNavDark: { backgroundColor: '#070707', borderTopColor: '#242424' },
  bottomNavItemActiveDark: { backgroundColor: '#202020' },
  bottomNavLabelDark: { color: '#A2A39E' },
  bottomNavLabelActiveDark: { color: '#F4F4F1' },
  bottomNavItem: { minWidth: 67, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12 },
  bottomNavItemActive: { backgroundColor: '#F1F4EE' },
  bottomNavLabel: { color: '#69746A', fontSize: 11, fontWeight: '500' },
  bottomNavLabelActive: { color: COLORS.green, fontWeight: '700' },
  pageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 27 },
  pageHeaderMobile: { alignItems: 'flex-start', marginBottom: 22, gap: 10 },
  pageHeaderCopy: { flex: 1 },
  pageHeaderAction: { flexDirection: 'row', alignItems: 'center' },
  eyebrow: { color: '#647067', fontSize: 11, fontWeight: '700', letterSpacing: 1.45, marginBottom: 9 },
  pageTitle: { color: COLORS.ink, fontFamily: 'Georgia', fontSize: 34, fontWeight: '500', letterSpacing: -0.7, lineHeight: 40 },
  pageTitleMobile: { fontSize: 29, lineHeight: 35 },
  pageSubtitle: { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginTop: 7 },
  headerAvatarButton: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12 },
  headerUserName: { fontSize: 12, color: COLORS.ink, fontWeight: '600' },
  headerUserCaption: { fontSize: 11, color: '#647067', marginTop: 3 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 20 },
  statCard: { flex: 1, minWidth: 145, backgroundColor: COLORS.white, borderRadius: 17, paddingHorizontal: 17, paddingTop: 15, paddingBottom: 16, borderWidth: 1, borderColor: '#EEF0EB' },
  statCardGreen: { backgroundColor: '#E9F0E8', borderColor: '#E9F0E8' },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statFootnote: { color: '#616D63', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  statFootnoteGreen: { color: '#526653' },
  statValue: { color: COLORS.ink, fontSize: 25, fontWeight: '600', letterSpacing: -0.6, marginTop: 11 },
  statValueGreen: { color: '#274332' },
  statLabel: { color: '#5F6A61', fontSize: 11, marginTop: 3 },
  statLabelGreen: { color: '#526653' },
  statMeterTrack: { height: 3, backgroundColor: '#D1DED0', borderRadius: 3, marginTop: 12, overflow: 'hidden' },
  statMeterFill: { height: 3, backgroundColor: '#55745B', borderRadius: 3 },
  heroCard: { backgroundColor: COLORS.green, minHeight: 244, borderRadius: 23, padding: 29, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  heroCardMobile: { minHeight: 227, padding: 22 },
  heroCopy: { flex: 1, alignItems: 'flex-start', zIndex: 1 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 16 },
  heroBadgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.lime },
  heroBadgeText: { color: '#AEBEAF', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  heroTitle: { color: '#F5F6F0', fontSize: 32, fontFamily: 'Georgia', lineHeight: 37, letterSpacing: -0.8 },
  heroTitleMobile: { fontSize: 29, lineHeight: 34 },
  heroDescription: { color: '#E7EEE7', fontSize: 12, marginTop: 12, fontWeight: '600' },
  heroDescriptionMuted: { color: '#98AA9C', fontWeight: '400' },
  heroButton: { backgroundColor: COLORS.lime, borderRadius: 11, height: 43, paddingHorizontal: 15, marginTop: 19, flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroButtonText: { color: COLORS.green, fontSize: 11, fontWeight: '700' },
  heroArt: { width: '43%', height: 200, alignItems: 'center', justifyContent: 'center', marginLeft: 16 },
  heroOrbit: { width: 213, height: 213, borderRadius: 107, borderWidth: 1, borderColor: '#33483A', position: 'absolute', right: 17, top: -6 },
  heroArtCard: { width: '92%', maxWidth: 325, backgroundColor: '#F2F4ED', borderRadius: 17, paddingHorizontal: 17, paddingTop: 16, paddingBottom: 13, transform: [{ rotate: '-2deg' }], shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 9 }, elevation: 6 },
  heroArtTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroArtDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#93B47D' },
  heroArtLabel: { color: '#5F6D63', fontSize: 11, fontWeight: '700', letterSpacing: 1, flex: 1 },
  heroWordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 21 },
  heroWordBefore: { color: '#48584B', fontSize: 33, fontFamily: 'Georgia', letterSpacing: -1.3 },
  heroWordFocus: { color: '#55734C', fontSize: 33, fontFamily: 'Georgia', fontWeight: '700', textDecorationLine: 'underline' },
  heroWordAfter: { color: '#48584B', fontSize: 33, fontFamily: 'Georgia', letterSpacing: -1.3 },
  heroArtBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  heroArtBottomText: { color: '#626D64', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  heroArtDivider: { width: 1, height: 10, backgroundColor: '#CDD3CA' },
  heroArtTag: { position: 'absolute', bottom: -3, right: -1, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: '#304536', borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ rotate: '2deg' }] },
  heroArtTagText: { color: '#EBF0E8', fontSize: 11, fontWeight: '600' },
  librarySection: { marginTop: 30 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, minHeight: 27 },
  sectionTitle: { color: COLORS.ink, fontSize: 17, fontWeight: '600', letterSpacing: -0.25 },
  textAction: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 5 },
  textActionLabel: { color: '#49604F', fontSize: 11, fontWeight: '600' },
  articleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  articleGridWide: { gap: 12 },
  articleCard: { width: '100%', backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#EAEEE7', borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 128 },
  articleCardGrid: { width: '48.8%', flexGrow: 1, minWidth: 310 },
  articleCardMobile: { minHeight: 118, padding: 10, gap: 11 },
  articleCardPressed: { opacity: 0.82 },
  coverArt: { width: 84, height: 112, borderRadius: 8, padding: 8, overflow: 'hidden', justifyContent: 'space-between', position: 'relative' },
  coverArtSmall: { width: 70, height: 94, padding: 7, borderRadius: 7 },
  coverSun: { position: 'absolute', width: 44, height: 44, borderRadius: 22, top: -17, right: -11, opacity: 0.13 },
  coverWords: { flex: 1, justifyContent: 'center' },
  coverWord: { fontSize: 11, fontWeight: '800', letterSpacing: 1, lineHeight: 13 },
  coverWordSmall: { fontSize: 11, lineHeight: 13, letterSpacing: 0.5 },
  coverRule: { width: 17, height: 2, borderRadius: 1, opacity: 0.5 },
  articleCardBody: { flex: 1, minWidth: 0, alignSelf: 'stretch', paddingVertical: 2, justifyContent: 'space-between' },
  articleCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categoryText: { color: '#637067', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  articleTitle: { color: COLORS.ink, fontFamily: 'Georgia', fontSize: 15, fontWeight: '500', letterSpacing: -0.1, marginTop: 5 },
  articleSubtitle: { color: '#5B665D', fontSize: 11, lineHeight: 16, marginTop: 3 },
  articleCardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 7, gap: 5 },
  articleMetaText: { color: '#616D63', fontSize: 11, flexShrink: 1 },
  articlePercent: { color: '#55735C', fontSize: 11, fontWeight: '700' },
  articleProgressTrack: { height: 3, backgroundColor: '#EFF1EC', borderRadius: 3, marginTop: 5, overflow: 'hidden' },
  articleProgressFill: { height: '100%', backgroundColor: '#83A77C', borderRadius: 3 },
  addReadingCard: { marginTop: 17, backgroundColor: '#EEF2EA', borderRadius: 15, paddingHorizontal: 15, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: '#E5EAE1' },
  addReadingIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#DCE7DA', alignItems: 'center', justifyContent: 'center' },
  addReadingCopy: { flex: 1 },
  addReadingTitle: { color: '#304536', fontSize: 11, fontWeight: '700' },
  addReadingSubtitle: { color: '#58675C', fontSize: 11, lineHeight: 15, marginTop: 3 },
  emptyState: { width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.line, paddingVertical: 37, paddingHorizontal: 22, marginTop: 12 },
  emptyStateIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#EAF0E8', alignItems: 'center', justifyContent: 'center' },
  emptyStateTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '600', marginTop: 13 },
  emptyStateBody: { color: COLORS.muted, fontSize: 11, textAlign: 'center', lineHeight: 17, marginTop: 6, maxWidth: 280 },
  emptyStateAction: { marginTop: 12, paddingVertical: 7, paddingHorizontal: 10 },
  emptyStateActionText: { color: '#48604D', fontSize: 11, fontWeight: '700' },
  actionButton: { height: 40, borderRadius: 11, backgroundColor: COLORS.green, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionButtonSubtle: { backgroundColor: '#EBF0E9' },
  actionButtonText: { color: COLORS.white, fontSize: 11, fontWeight: '700' },
  actionButtonTextSubtle: { color: '#425B49' },
  searchField: { height: 48, borderRadius: 13, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#E8ECE5', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, color: COLORS.ink, fontSize: 12, paddingVertical: 8 },
  filtersRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  filterChip: { height: 32, borderRadius: 10, paddingHorizontal: 12, backgroundColor: '#EEF0EB', alignItems: 'center', justifyContent: 'center' },
  filterChipActive: { backgroundColor: COLORS.green },
  filterChipText: { color: '#59665D', fontSize: 11, fontWeight: '600' },
  filterChipTextActive: { color: COLORS.white },
  libraryListHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 },
  libraryCount: { color: '#637368', fontSize: 11, letterSpacing: 1.1, fontWeight: '700' },
  libraryCountMuted: { color: '#616D63', fontSize: 11, letterSpacing: 0.8, fontWeight: '600' },
  progressSummaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 13, marginBottom: 17 },
  progressSummaryCard: { flex: 1, minWidth: 240, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#E9ECE5', borderRadius: 18, padding: 19 },
  progressSummaryDark: { backgroundColor: COLORS.green, borderColor: COLORS.green },
  progressSummaryTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressSummaryIcon: { width: 28, height: 28, borderRadius: 9, backgroundColor: '#EAF0E7', alignItems: 'center', justifyContent: 'center' },
  progressSummaryIconDark: { width: 28, height: 28, borderRadius: 9, backgroundColor: '#314438', alignItems: 'center', justifyContent: 'center' },
  progressSummaryMicro: { color: '#5F6D63', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  progressSummaryMicroDark: { color: '#A2B0A3', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  progressSummaryValue: { color: COLORS.ink, fontSize: 30, fontWeight: '600', letterSpacing: -1, marginTop: 18 },
  progressSummaryValueDark: { color: COLORS.white, fontSize: 30, fontWeight: '600', letterSpacing: -1, marginTop: 18 },
  progressSummaryUnit: { color: '#566459', fontSize: 13, fontWeight: '500', letterSpacing: 0 },
  progressSummaryUnitDark: { color: '#A8B7A9', fontSize: 13, fontWeight: '500', letterSpacing: 0 },
  progressSummaryCaption: { color: '#5B675D', fontSize: 11, marginTop: 4 },
  progressSummaryCaptionDark: { color: '#A0AEA1', fontSize: 11, marginTop: 4 },
  goalTrack: { height: 4, backgroundColor: '#EDF0E9', borderRadius: 4, marginTop: 17, overflow: 'hidden' },
  goalFill: { height: '100%', backgroundColor: '#769676', borderRadius: 4 },
  chartCard: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#E9ECE5', borderRadius: 19, padding: 20, marginBottom: 27 },
  chartHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardKicker: { color: '#636F65', fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  chartTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '600', marginTop: 6 },
  chartPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1F3EE', paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8 },
  chartPillDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#84A77E' },
  chartPillText: { color: '#606B61', fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  chartArea: { height: 190, marginTop: 15, position: 'relative' },
  chartGridLines: { position: 'absolute', top: 19, bottom: 24, left: 0, right: 0, justifyContent: 'space-between' },
  chartGridLine: { borderTopWidth: 1, borderColor: '#F0F2ED', borderStyle: 'dashed' },
  barsRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'stretch', zIndex: 1 },
  barColumn: { flex: 1, alignItems: 'center' },
  barValueWrap: { height: 20, justifyContent: 'center' },
  barValue: { color: '#616D63', fontSize: 11, fontWeight: '600' },
  barValueCurrent: { color: '#55745B' },
  barTrack: { width: 20, flex: 1, backgroundColor: 'transparent', justifyContent: 'flex-end', alignItems: 'center', marginTop: 5, marginBottom: 7 },
  barFill: { width: 17, backgroundColor: '#DDE8DC', borderTopLeftRadius: 7, borderTopRightRadius: 7 },
  barFillCurrent: { backgroundColor: '#7EA07C' },
  barDay: { color: '#616D63', fontSize: 11, fontWeight: '600' },
  barDayCurrent: { color: '#48644F', fontWeight: '800' },
  chartFooter: { borderTopWidth: 1, borderTopColor: '#EFF1EC', paddingTop: 12, marginTop: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  chartFooterText: { color: '#5B675D', fontSize: 11 },
  chartFooterHighlight: { color: '#55745B', fontSize: 11, fontWeight: '700' },
  achievementRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  achievementCard: { flex: 1, minWidth: 140, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#E9ECE5', borderRadius: 16, padding: 15 },
  achievementIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  achievementTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  achievementBody: { color: '#5F6B62', fontSize: 11, marginTop: 4, lineHeight: 13 },
  achievementProgress: { color: '#526653', fontSize: 11, fontWeight: '700', marginTop: 10 },
  progressLink: { marginTop: 20, borderRadius: 14, backgroundColor: '#EAF0E8', padding: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLinkText: { color: '#3D5945', fontSize: 11, fontWeight: '600' },
  settingsPanel: { backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: '#E9ECE5', padding: 19 },
  settingsPanelSecond: { marginTop: 13 },
  settingsSectionTitle: { color: COLORS.ink, fontSize: 13, fontWeight: '700', marginBottom: 15 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 53 },
  settingIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#EDF2EB', alignItems: 'center', justifyContent: 'center' },
  typographyEditButton: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#E8EEE7', alignItems: 'center', justifyContent: 'center' },
  typographyEditButtonText: { color: '#405B47', fontSize: 11, fontWeight: '700' },
  settingCopy: { flex: 1 },
  settingTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '600' },
  settingCaption: { color: '#5B675D', fontSize: 11, marginTop: 4, lineHeight: 14 },
  settingValue: { color: '#5F7563', fontSize: 11, fontWeight: '700' },
  speedStepper: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 3, backgroundColor: '#F0F3ED', borderRadius: 10 },
  speedStepperDark: { backgroundColor: '#1B291F' },
  speedStepperButton: { width: 25, height: 25, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2E9E0' },
  speedStepperDarkButton: { backgroundColor: '#2B3B2F' },
  speedStepperValue: { minWidth: 52, textAlign: 'center', color: '#45634D', fontSize: 11, fontWeight: '700' },
  speedStepperValueDark: { color: '#D7E1D5' },
  speedStepperUnit: { color: '#526653', fontSize: 11, fontWeight: '600' },
  textSizeButtonLabel: { color: '#526A57', fontSize: 11, fontWeight: '700' },
  speedOptions: { flexDirection: 'row', gap: 7, marginTop: 10, marginBottom: 18, marginLeft: 45 },
  speedOption: { flex: 1, height: 34, borderRadius: 9, backgroundColor: '#F2F4EF', alignItems: 'center', justifyContent: 'center' },
  speedOptionActive: { backgroundColor: COLORS.green },
  speedOptionText: { color: '#59665D', fontSize: 11, fontWeight: '600' },
  speedOptionTextActive: { color: COLORS.lime },
  settingsDivider: { height: 1, backgroundColor: '#EFF1EC', marginVertical: 12 },
  goalOptions: { flexDirection: 'row', gap: 7, marginTop: 8, marginBottom: 4, marginLeft: 45 },
  goalOption: { flex: 1, height: 33, borderRadius: 9, backgroundColor: '#F2F4EF', alignItems: 'center', justifyContent: 'center' },
  goalOptionActive: { backgroundColor: '#E8F0E7', borderWidth: 1, borderColor: '#DCE8DB' },
  goalOptionText: { color: '#5E695F', fontSize: 11, fontWeight: '600' },
  goalOptionTextActive: { color: '#46634D' },
  toggle: { width: 43, height: 25, borderRadius: 13, backgroundColor: '#D9DED8', justifyContent: 'center', paddingHorizontal: 3 },
  toggleActive: { backgroundColor: '#55765D' },
  toggleKnob: { width: 19, height: 19, borderRadius: 10, backgroundColor: COLORS.white, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  toggleKnobActive: { alignSelf: 'flex-end' },
  privacyNote: { marginTop: 15, backgroundColor: '#EAF0E8', borderRadius: 14, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 12 },
  privacyIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#DCE8DA', alignItems: 'center', justifyContent: 'center' },
  privacyCopy: { flex: 1 },
  privacyTitle: { color: '#3D5A44', fontSize: 11, fontWeight: '700' },
  privacyBody: { color: '#526653', fontSize: 11, lineHeight: 15, marginTop: 3 },
  readerRoot: { flex: 1, minHeight: 0, backgroundColor: '#F5F5F2', justifyContent: 'space-between' },
  readerTopBar: { height: 69, paddingHorizontal: 28, borderBottomWidth: 1, borderBottomColor: '#E0E0DB', flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: '#F7F7F4' },
  readerTopBarMobile: { height: 61, paddingHorizontal: 15, gap: 9 },
  readerCloseButton: { width: 36, height: 36, borderWidth: 1, borderColor: '#D6D6D1', borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F7F4' },
  readerTitleCopy: { flex: 1, minWidth: 0 },
  readerEyebrow: { color: '#62635D', fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 3 },
  readerArticleTitle: { color: '#20211E', fontSize: 12, fontWeight: '600' },
  transcriptButton: { height: 35, borderWidth: 1, borderColor: '#D6D6D1', borderRadius: 5, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 6 },
  transcriptButtonText: { color: '#393A36', fontSize: 11, fontWeight: '600' },
  readerTypographyButton: { width: 35, height: 35, borderWidth: 1, borderColor: '#D6D6D1', borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F7F4' },
  readerTypographyButtonText: { color: '#30312D', fontSize: 12, fontWeight: '700' },
  readerBody: { width: '100%', maxWidth: 1360, alignSelf: 'center', flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', paddingHorizontal: 38, paddingVertical: 22 },
  readerBodyMobile: { flexDirection: 'column', paddingHorizontal: 17, paddingTop: 3, paddingBottom: 7 },
  readerStage: { flex: 1, minWidth: 0, minHeight: 0, position: 'relative', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  readerStageMobile: { minHeight: 200, paddingHorizontal: 0 },
  readerSessionMeta: { position: 'absolute', top: 8, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readerLiveBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#E0E0DB', paddingHorizontal: 8, paddingVertical: 5 },
  readerLiveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#A7A8A2' },
  readerLiveDotActive: { backgroundColor: '#65805F' },
  readerLiveText: { color: '#595A55', fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  readerTime: { color: '#62635D', fontSize: 11, fontWeight: '600', letterSpacing: 0.8 },
  focusMarker: { position: 'absolute', left: '50%', top: '31%', width: 1, height: 31, backgroundColor: '#BFC0BA' },
  focusMarkerBottom: { position: 'absolute', left: '50%', bottom: '31%', width: 1, height: 31, backgroundColor: '#BFC0BA' },
  readerWordLine: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  readerWordPart: { color: '#151613', fontFamily: 'Georgia', letterSpacing: -1.2 },
  readerWordBefore: { flex: 1, textAlign: 'right' },
  readerWordAfter: { flex: 1, textAlign: 'left' },
  readerFocusLetter: { color: '#B8322B', fontWeight: '700' },
  readerFocusLetterSystem: { fontWeight: '700' },
  readerFocusLetterHidden: { color: '#151613' },
  readerStageHint: { position: 'absolute', top: '64%', color: '#666762', fontSize: 11, letterSpacing: 0.15, textAlign: 'center' },
  readerStageBottom: { position: 'absolute', bottom: 1, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  readerTextSizeLabel: { color: '#62635D', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  readerTextSizeRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  readerControls: { width: 205, alignSelf: 'stretch', justifyContent: 'center', marginLeft: 26, paddingLeft: 20, borderLeftWidth: 1, borderLeftColor: '#DDDDD8' },
  readerControlsMobile: { width: '100%', flexShrink: 0, alignSelf: 'auto', justifyContent: 'flex-start', marginLeft: 0, paddingLeft: 0, paddingTop: 11, borderLeftWidth: 0, borderTopWidth: 1, borderTopColor: '#DDDDD8' },
  readerProgressMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 },
  readerProgressCount: { color: '#343530', fontSize: 11, fontWeight: '700' },
  readerProgressSlash: { color: '#62635D', fontSize: 11, fontWeight: '600', letterSpacing: 0.4 },
  readerProgressPercent: { color: '#62635D', fontSize: 11, fontWeight: '600' },
  readerProgressTrack: { height: 2, backgroundColor: '#DADAD5', overflow: 'hidden' },
  readerProgressFill: { height: '100%', backgroundColor: '#E14B42' },
  playerControlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 13, marginTop: 19, marginBottom: 20 },
  skipButton: { width: 37, height: 37, borderWidth: 1, borderColor: '#D5D5D0', borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  playButton: { width: 48, height: 48, borderRadius: 8, backgroundColor: '#191A17', alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
  playButtonPressed: { opacity: 0.78 },
  speedPickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 },
  speedPickerLabel: { color: '#64655F', fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  speedPickerCurrent: { color: '#30312D', fontSize: 11, fontWeight: '700' },
  readerSpeedStepper: { alignItems: 'center', marginTop: 9 },
  readerSpeedOptions: { flexDirection: 'row', backgroundColor: '#EAEAE6', padding: 3, gap: 2 },
  readerSpeedOption: { height: 29, flex: 1, alignItems: 'center', justifyContent: 'center' },
  readerSpeedOptionActive: { backgroundColor: '#21221F' },
  readerSpeedText: { color: '#62635D', fontSize: 11, fontWeight: '600' },
  readerSpeedTextActive: { color: '#F5F5F2', fontWeight: '700' },
  punctuationNote: { color: '#62635D', fontSize: 11, textAlign: 'center', marginTop: 8 },
  readerFooter: { height: 63, borderTopWidth: 1, borderTopColor: '#E0E0DB', justifyContent: 'center', paddingHorizontal: 28, backgroundColor: '#F7F7F4' },
  readerFooterMobile: { height: 57, paddingHorizontal: 15 },
  readerFooterInner: { width: '100%', maxWidth: 1360, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readerFooterBrand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  readerFooterLabel: { color: '#62635D', fontSize: 11 },
  finishButton: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 9, paddingHorizontal: 11 },
  finishButtonText: { color: '#30312E', fontSize: 11, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(12, 20, 15, 0.60)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalBackdropPressable: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  modalKeyboardWrap: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  addModal: { width: '100%', maxWidth: 540, maxHeight: '92%', flexShrink: 1, backgroundColor: '#FAFBF7', borderRadius: 21, padding: 23, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 9 },
  addModalMobile: { maxWidth: 520, padding: 19, maxHeight: '92%' },
  addModalScroll: { width: '100%', flexShrink: 1 },
  addModalScrollContent: { flexGrow: 0 },
  modalSubmitDisabled: { opacity: 0.62 },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, gap: 10 },
  modalEyebrow: { color: '#626D64', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 5 },
  modalTitle: { color: COLORS.ink, fontSize: 20, fontFamily: 'Georgia', letterSpacing: -0.4 },
  modalClose: { width: 33, height: 33, borderRadius: 11, backgroundColor: '#EDF1E9', alignItems: 'center', justifyContent: 'center' },
  importFileButton: { minHeight: 61, borderRadius: 13, borderWidth: 1, borderColor: '#DDE7DB', backgroundColor: '#EFF4EC', paddingHorizontal: 11, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 },
  importFileButtonDisabled: { opacity: 0.7 },
  importFileIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DFEADD' },
  importFileCopy: { flex: 1 },
  importFileTitle: { color: '#35523C', fontSize: 11, fontWeight: '700' },
  importFileSubtitle: { color: '#59675D', fontSize: 11, marginTop: 4 },
  formatSupportText: { color: '#626D64', fontSize: 11, lineHeight: 16, marginTop: 7, marginBottom: 3 },
  importNote: { color: '#626D64', fontSize: 11, lineHeight: 16, marginBottom: 3 },
  orDivider: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10, marginBottom: 15 },
  orDividerLine: { flex: 1, height: 1, backgroundColor: '#E9EDE6' },
  orDividerText: { color: '#616D63', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  fieldLabel: { color: '#59675D', fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 7 },
  fieldOptional: { color: '#677268', fontWeight: '500' },
  modalInput: { height: 43, borderWidth: 1, borderColor: '#E4E8E0', borderRadius: 10, paddingHorizontal: 12, color: COLORS.ink, backgroundColor: COLORS.white, fontSize: 12 },
  bodyFieldLabel: { marginTop: 16 },
  modalTextArea: { height: 160, borderWidth: 1, borderColor: '#E4E8E0', borderRadius: 10, paddingHorizontal: 12, paddingTop: 11, color: COLORS.ink, backgroundColor: COLORS.white, fontSize: 13, lineHeight: 19 },
  formError: { color: '#9B4738', fontSize: 11, marginTop: 8 },
  modalActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  modalHelper: { color: '#626D64', fontSize: 11 },
  modalSubmit: { height: 39, paddingHorizontal: 13, backgroundColor: COLORS.lime, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalSubmitText: { color: COLORS.green, fontSize: 11, fontWeight: '700' },
  transcriptModal: { width: '100%', maxWidth: 600, maxHeight: '82%', backgroundColor: '#FAFBF7', borderRadius: 21, padding: 22 },
  transcriptModalMobile: { maxWidth: 520, maxHeight: '88%', padding: 18 },
  transcriptScroll: { flexGrow: 0, marginBottom: 13 },
  transcriptBody: { color: '#566258', fontSize: 13, lineHeight: 22 },
  transcriptFooter: { borderTopWidth: 1, borderTopColor: '#E9EDE6', paddingTop: 12, color: '#5C685E', fontSize: 11 },
  typographyModal: { width: '100%', maxWidth: 580, maxHeight: '92%', backgroundColor: '#FAFBF7', borderRadius: 21, padding: 21, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  typographyModalMobile: { maxWidth: 520, maxHeight: '94%', padding: 16 },
  typographyHeaderCopy: { flex: 1, minWidth: 0 },
  typographySubtitle: { color: '#626D64', fontSize: 11, marginTop: 4, lineHeight: 15 },
  typographyScroll: { flexGrow: 0, flexShrink: 1 },
  typographyScrollContent: { paddingBottom: 6 },
  typographyPreview: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 15, padding: 15, marginBottom: 16 },
  typographyPreviewLabel: { color: '#526653', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  typographyPreviewSample: { color: COLORS.ink, fontSize: 24, lineHeight: 31, marginTop: 11 },
  typographyPreviewMeta: { color: '#5B675D', fontSize: 11, marginTop: 7 },
  typographyLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EAF0E8', borderRadius: 10, padding: 10, marginBottom: 12 },
  typographyLoadingText: { color: '#526653', fontSize: 11 },
  typographyError: { color: '#9B4738', fontSize: 11, lineHeight: 15, marginBottom: 10 },
  typographyPropertySection: { marginBottom: 15 },
  typographyPropertyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  typographySectionTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  typographyPropertyValue: { color: '#526653', fontSize: 11, fontWeight: '700' },
  typographyOptionRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  typographyOption: { flex: 1, minHeight: 38, paddingHorizontal: 8, borderRadius: 10, backgroundColor: '#F2F4EF', alignItems: 'center', justifyContent: 'center' },
  typographyOptionActive: { backgroundColor: COLORS.green },
  typographyOptionText: { color: '#59665D', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  typographyOptionTextActive: { color: COLORS.white },
  typographyFontHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1 },
  typographySelectedFont: { color: '#526653', fontSize: 11, fontWeight: '700' },
  typographyCategoryRow: { flexDirection: 'row', gap: 8, paddingVertical: 11 },
  typographyCategory: { minHeight: 33, paddingHorizontal: 13, borderRadius: 10, backgroundColor: '#EEF0EB', alignItems: 'center', justifyContent: 'center' },
  typographyCategoryActive: { backgroundColor: COLORS.green },
  typographyCategoryText: { color: '#59665D', fontSize: 11, fontWeight: '600' },
  typographyCategoryTextActive: { color: COLORS.white },
  typographyFontList: { gap: 7 },
  typographyFontRow: { minHeight: 54, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#E6E9E2', backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  typographyFontRowSelected: { backgroundColor: '#F0F4EE', borderColor: '#AAB9A5' },
  typographyFontCopy: { flex: 1 },
  typographyFontName: { color: COLORS.ink, fontSize: 13, fontWeight: '600' },
  typographyFontNameSelected: { color: '#304536', fontWeight: '700' },
  typographyFontCategory: { color: '#626D64', fontSize: 11, marginTop: 2 },
  typographyNote: { color: '#5B675D', fontSize: 11, lineHeight: 16, marginTop: 14, marginBottom: 6 },
  typographyFooter: { borderTopWidth: 1, borderTopColor: '#E9EDE6', paddingTop: 12, marginTop: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  typographyResetButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  typographyResetText: { color: '#526653', fontSize: 11, fontWeight: '600' },
  typographyDoneButton: { minHeight: 40, minWidth: 86, borderRadius: 10, backgroundColor: COLORS.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  typographyDoneText: { color: COLORS.white, fontSize: 11, fontWeight: '700' },
};
