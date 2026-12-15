import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutGrid,
  Building2,
  FileText,
  BarChart3,
  Users,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  Handshake,
  CalendarDays,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  SidebarProvider,
  useSidebar,
} from './ui/sidebar';
import { UserProfile, UserRole } from '../App';
import LandlordDashboardHeader from './LandlordDashboardHeader';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from './ui/sheet';
import { useIsMobile } from './ui/use-mobile';
import { useMessagingContext } from '../../../contexts/MessagingContext';
import { MobileHeaderTopBar } from '../../../components/common/MobileHeaderTopBar';
import { MobileBottomNav } from '../../../components/common/MobileBottomNav';
import { MobileCommandSheet } from '../../../components/common/MobileCommandSheet';
import '../styles/sidebarOverview.css';

const proptiiLogoSmall = '/images/Proptii ico.png';

const requestSignIn = () => {
  if (window.self !== window.top) {
    window.parent.postMessage({ type: 'REQUIRE_AUTH', payload: {} }, '*');
  } else {
    window.dispatchEvent(new CustomEvent('require-auth', { detail: {} }));
  }
};

export type NavigationScreen =
  | 'dashboard'
  | 'properties'
  | 'documents'
  | 'viewings'
  | 'clients'
  | 'insights'
  | 'inbox'
  | 'contracts'
  | 'offers'
  | 'messages'
  | 'settings'
  | 'referencing';

interface MainLayoutProps {
  currentScreen: NavigationScreen;
  onNavigate: (screen: NavigationScreen) => void;
  onQuickAction?: (actionId: string) => void;
  userProfile: UserProfile | null;
  userRole: UserRole;
  isAuthenticated: boolean;
  children: React.ReactNode;
}

type NavItem = {
  id: NavigationScreen;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hasNotification?: boolean;
  /** Numeric badge count — shown as a red pill instead of the plain dot */
  unreadBadge?: number;
};

const screenToPath: Record<NavigationScreen, string> = {
  dashboard: '/dashboard',
  viewings: '/viewings',
  properties: '/properties',
  documents: '/documents',
  contracts: '/contracts',
  offers: '/offers',
  clients: '/clients',
  insights: '/insights',
  inbox: '/inbox',
  messages: '/messages',
  settings: '/settings',
  referencing: '/referencing',
};

function goHomeOrSignIn(userProfile: UserProfile | null) {
  if (!userProfile) {
    requestSignIn();
  } else {
    window.location.href = '/';
  }
}

function SidebarBrand({ userProfile, collapsed }: { userProfile: UserProfile | null; collapsed?: boolean }) {
  return (
    <button
      type="button"
      className="ll-sidebar-brand"
      onClick={() => goHomeOrSignIn(userProfile)}
      title="Go to Tenant App"
    >
      <img src={proptiiLogoSmall} alt="Proptii" className="ll-sidebar-brand-icon" />
      {!collapsed && <span className="ll-sidebar-brand-title">proptii</span>}
    </button>
  );
}

function SidebarNavList({
  navigationItems,
  currentScreen,
  onNavigate,
  collapsed,
  onItemClick,
}: {
  navigationItems: NavItem[];
  currentScreen: NavigationScreen;
  onNavigate: (screen: NavigationScreen) => void;
  collapsed?: boolean;
  onItemClick?: () => void;
}) {
  const location = useLocation();

  return (
    <ul className="ll-sidebar-nav">
      {navigationItems.map((item) => {
        const path = screenToPath[item.id] || '/dashboard';
        const currentPath = location.pathname.startsWith('/landlord')
          ? location.pathname.slice('/landlord'.length) || '/'
          : location.pathname;
        const isActive = currentPath === path || currentScreen === item.id;
        return (
          <li key={item.id}>
            <button
              type="button"
              className={`ll-sidebar-nav-item${isActive ? ' is-active' : ''}`}
              onClick={() => {
                onNavigate(item.id);
                onItemClick?.();
              }}
              title={collapsed ? item.label : undefined}
            >
              <span className="ll-sidebar-nav-icon-wrap">
                <item.icon className="w-5 h-5" />
                {item.hasNotification && <span className="ll-sidebar-nav-dot" />}
                {(item.unreadBadge ?? 0) > 0 && (
                  <span
                    aria-label={`${item.unreadBadge} unread`}
                    style={{
                      position: 'absolute',
                      top: '-6px',
                      right: '-8px',
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      fontSize: '10px',
                      fontWeight: 700,
                      lineHeight: 1,
                      minWidth: '16px',
                      height: '16px',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 3px',
                      pointerEvents: 'none',
                    }}
                  >
                    {(item.unreadBadge ?? 0) > 99 ? '99+' : String(item.unreadBadge)}
                  </span>
                )}
              </span>
              <span className="ll-sidebar-nav-text">{item.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SidebarUserCard({ userProfile, collapsed }: { userProfile: UserProfile | null; collapsed?: boolean }) {
  if (!userProfile) return null;

  return (
    <div className="ll-sidebar-user">
      <div className="ll-sidebar-user-name">{collapsed ? userProfile.name.split(' ')[0] : userProfile.name}</div>
      <div className="ll-sidebar-user-email">{userProfile.email}</div>
    </div>
  );
}

function CustomSidebar({
  navigationItems,
  currentScreen,
  onNavigate,
  userProfile,
}: {
  navigationItems: NavItem[];
  currentScreen: NavigationScreen;
  onNavigate: (screen: NavigationScreen) => void;
  userProfile: UserProfile | null;
}) {
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === 'collapsed';

  return (
    <div className="group peer hidden md:block" data-collapsible="icon">
      <aside
        className={`ll-sidebar fixed inset-y-0 left-0 z-10 h-screen transition-all duration-300 ease-out${
          isCollapsed ? ' is-collapsed' : ''
        }`}
        style={{
          width: isCollapsed ? 'var(--sidebar-width-collapsed)' : 'var(--sidebar-width)',
        }}
      >
        <div className="ll-sidebar-inner">
          <SidebarBrand userProfile={userProfile} collapsed={isCollapsed} />

          <SidebarNavList
            navigationItems={navigationItems}
            currentScreen={currentScreen}
            onNavigate={onNavigate}
            collapsed={isCollapsed}
          />

          <button
            type="button"
            className="ll-sidebar-collapse"
            onClick={toggleSidebar}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="h-[18px] w-[18px]" /> : <ChevronLeft className="h-[18px] w-[18px]" />}
          </button>

          <SidebarUserCard userProfile={userProfile} collapsed={isCollapsed} />
        </div>
      </aside>

      <div
        className="transition-all duration-300 ease-out"
        style={{
          width: isCollapsed ? 'var(--sidebar-width-collapsed)' : 'var(--sidebar-width)',
        }}
      />
    </div>
  );
}

function MobileSidebar({
  navigationItems,
  currentScreen,
  onNavigate,
  userProfile,
  open,
  onOpenChange,
}: {
  navigationItems: NavItem[];
  currentScreen: NavigationScreen;
  onNavigate: (screen: NavigationScreen) => void;
  userProfile: UserProfile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="w-[280px] max-w-[85vw] h-[100dvh] p-0 z-[960] ll-sidebar ll-sidebar-mobile"
        overlayClassName="z-[950]"
      >
        <div className="ll-sidebar-inner">
          <SheetHeader className="p-0 space-y-0 text-left">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SidebarBrand userProfile={userProfile} />
          </SheetHeader>

          <SidebarNavList
            navigationItems={navigationItems}
            currentScreen={currentScreen}
            onNavigate={onNavigate}
            onItemClick={() => onOpenChange(false)}
          />

          <SidebarUserCard userProfile={userProfile} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function MainLayout({
  currentScreen,
  onNavigate,
  onQuickAction,
  userProfile,
  userRole,
  isAuthenticated,
  children,
}: MainLayoutProps) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [commandSheetOpen, setCommandSheetOpen] = useState(false);
  const isMobile = useIsMobile();
  const { unreadCount } = useMessagingContext();

  useEffect(() => {
    const handleOpenMobileSidebar = () => setMobileSidebarOpen(true);
    window.addEventListener('open-mobile-sidebar', handleOpenMobileSidebar);
    return () => window.removeEventListener('open-mobile-sidebar', handleOpenMobileSidebar);
  }, []);

  const screenTitleMap: Record<NavigationScreen, string> = {
    dashboard: 'Dashboard',
    properties: 'Properties',
    documents: 'Files',
    viewings: 'Viewings',
    contracts: 'Contracts',
    offers: 'Offers & Sales',
    clients: 'Clients',
    referencing: 'Referencing',
    messages: 'Messages',
    inbox: 'Inbox',
    insights: 'Analytics',
    settings: 'Settings',
  };

  const navigationItems: NavItem[] = [
    { id: 'dashboard', icon: LayoutGrid, label: 'Dashboard' },
    { id: 'properties', icon: Building2, label: 'Properties' },
    { id: 'documents', icon: FileText, label: 'Files' },
    { id: 'viewings', icon: CalendarDays, label: 'Viewings' },
    { id: 'contracts', icon: FileSignature, label: 'Contracts', hasNotification: true },
    { id: 'offers', icon: Handshake, label: 'Offers & Sales' },
    { id: 'clients', icon: Users, label: 'Clients' },
    { id: 'referencing', icon: ShieldCheck, label: 'Referencing' },
    { id: 'messages', icon: MessageSquare, label: 'Messages', unreadBadge: unreadCount },
    { id: 'insights', icon: BarChart3, label: 'Analytics' },
    { id: 'settings', icon: Settings, label: 'Settings' },
  ];

  const handleMobileNavClick = (id: string) => {
    onNavigate(id as NavigationScreen);
  };

  return (
    <SidebarProvider>
      <div
        className={`flex min-h-screen w-full overflow-x-hidden${currentScreen === 'messages' || currentScreen === 'inbox' ? ' ll-viewport-height' : ''}`}
        style={
          {
            '--sidebar-width': '250px',
            '--sidebar-width-collapsed': '80px',
            ...(currentScreen === 'messages' || currentScreen === 'inbox'
              ? { overflow: 'hidden' }
              : {}),
          } as React.CSSProperties
        }
      >
        {/* Pattern 1: Mobile Header Top Bar (Avatar Hub) */}
        {currentScreen !== 'clients' && (
          <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-white">
            <MobileHeaderTopBar
              userName={userProfile?.name || 'Agent User'}
              userPhoto={userProfile?.photoURL}
              userRole={userRole}
              title={screenTitleMap[currentScreen] || 'Dashboard'}
              showTitle={false}
              onOpenSidebar={() => setMobileSidebarOpen(true)}
              onOpenSettings={() => onNavigate('settings')}
              onOpenNotifications={() => onNavigate('messages')}
              unreadCount={unreadCount}
            />
          </div>
        )}

        <CustomSidebar
          navigationItems={navigationItems}
          currentScreen={currentScreen}
          onNavigate={onNavigate}
          userProfile={userProfile}
        />

        <MobileSidebar
          navigationItems={navigationItems}
          currentScreen={currentScreen}
          onNavigate={onNavigate}
          userProfile={userProfile}
          open={mobileSidebarOpen}
          onOpenChange={setMobileSidebarOpen}
        />

        <main
          className={`flex-1 min-w-0 overflow-x-hidden${currentScreen === 'messages' || currentScreen === 'inbox' ? ' ll-viewport-height' : ''}`}
          style={{
            backgroundColor:
              currentScreen === 'dashboard'
                ? '#f4f6fb'
                : currentScreen === 'properties' ||
                    currentScreen === 'clients' ||
                    currentScreen === 'referencing' ||
                    currentScreen === 'insights' ||
                    currentScreen === 'messages' ||
                    currentScreen === 'inbox' ||
                    currentScreen === 'documents' ||
                    currentScreen === 'viewings' ||
                    currentScreen === 'offers' ||
                    currentScreen === 'settings'
                  ? '#f8fafc'
                  : currentScreen === 'contracts'
                    ? '#fbfbfe'
                    : '#F7F7F7',
            paddingBottom: isMobile ? 'calc(76px + env(safe-area-inset-bottom, 0px))' : undefined,
            ...(currentScreen === 'messages' || currentScreen === 'inbox'
              ? {
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                }
              : {}),
          }}
        >
          {currentScreen !== 'clients' && (
            <div className={`lg:hidden h-[60px]${currentScreen === 'messages' || currentScreen === 'inbox' ? ' flex-shrink-0' : ''}`} />
          )}
          {currentScreen !== 'dashboard' &&
            currentScreen !== 'properties' &&
            currentScreen !== 'contracts' &&
            currentScreen !== 'offers' &&
            currentScreen !== 'clients' &&
            currentScreen !== 'referencing' &&
            currentScreen !== 'insights' &&
            currentScreen !== 'messages' &&
            currentScreen !== 'inbox' &&
            currentScreen !== 'documents' &&
            currentScreen !== 'viewings' &&
            currentScreen !== 'settings' && (
            <div className="mt-4 md:mt-6 px-4 lg:px-6 w-full max-w-7xl mx-auto">
              <LandlordDashboardHeader
                userProfile={userProfile}
                userRole={userRole}
                isAuthenticated={isAuthenticated}
              />
            </div>
          )}
          {currentScreen === 'messages' || currentScreen === 'inbox' ? (
            <div className="flex-1 min-h-0 h-full overflow-hidden flex flex-col">
              {children}
            </div>
          ) : (
            children
          )}
        </main>

        {/* Pattern 2: Mobile Bottom Command Dock */}
        <MobileBottomNav
          activeTab={currentScreen}
          onTabClick={handleMobileNavClick}
          onOpenCommandSheet={() => setCommandSheetOpen(true)}
          role="landlord"
        />

        {/* Mobile Command Launcher Sheet */}
        <MobileCommandSheet
          isOpen={commandSheetOpen}
          onClose={() => setCommandSheetOpen(false)}
          role="landlord"
          onNavigate={(id) => onNavigate(id as NavigationScreen)}
          onQuickAction={(actionId) => {
            setCommandSheetOpen(false);
            if (onQuickAction) {
              onQuickAction(actionId);
            } else {
              if (actionId === 'send-contract') {
                onNavigate('contracts');
                window.dispatchEvent(new CustomEvent('open-send-contract'));
              } else if (actionId === 'add-property') {
                onNavigate('properties');
                window.dispatchEvent(new CustomEvent('open-add-property'));
              } else if (actionId === 'add-tenant') {
                onNavigate('clients');
                window.dispatchEvent(new CustomEvent('open-add-tenant'));
              } else if (actionId === 'book-viewing') {
                onNavigate('viewings');
                window.dispatchEvent(new CustomEvent('open-book-viewing'));
              }
            }
          }}
        />
      </div>
    </SidebarProvider>
  );
}
