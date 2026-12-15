import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  FolderOpen,
  Handshake,
  Kanban,
  LayoutGrid,
  MessageSquare,
  Plus,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { SidebarProvider, useSidebar } from '../../landlord_agent/src/components/ui/sidebar';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../../landlord_agent/src/components/ui/sheet';
import { useIsMobile } from '../../landlord_agent/src/components/ui/use-mobile';
import { MobileHeaderTopBar } from '../common/MobileHeaderTopBar';
import { MobileBottomNav, type MobileNavItem } from '../common/MobileBottomNav';
import '../../landlord_agent/src/styles/sidebarOverview.css';
import '../../landlord_agent/src/styles/dashboardOverview.css';

export type AgentNavScreen =
  | 'dashboard'
  | 'pipeline'
  | 'properties'
  | 'clients'
  | 'viewings'
  | 'referencing'
  | 'offers'
  | 'contracts'
  | 'files'
  | 'messages'
  | 'analytics'
  | 'settings';

export interface AgentNavItem {
  id: AgentNavScreen;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const NAV_ITEMS: AgentNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'pipeline', label: 'Pipeline', icon: Kanban },
  { id: 'properties', label: 'Properties', icon: Building2 },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'viewings', label: 'Viewings', icon: CalendarDays },
  { id: 'contracts', label: 'Contracts', icon: FileSignature },
  { id: 'offers', label: 'Offers & Sales', icon: Handshake },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'referencing', label: 'Referencing', icon: ShieldCheck },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SCREEN_TITLES: Record<AgentNavScreen, string> = {
  dashboard: 'Dashboard',
  pipeline: 'Lettings & Sales Pipeline',
  properties: 'Properties',
  clients: 'Clients',
  viewings: 'Viewings',
  referencing: 'Referencing',
  offers: 'Offers & Sales',
  contracts: 'Contracts',
  files: 'Files',
  messages: 'Messages',
  analytics: 'Analytics',
  settings: 'Settings',
};

interface AgentPortalLayoutProps {
  currentScreen: AgentNavScreen;
  onNavigate: (screen: AgentNavScreen) => void;
  onQuickAction: (action: 'add-property' | 'add-tenant' | 'add-landlord' | 'add-buyer' | 'new-deal') => void;
  agencyName: string;
  userName: string;
  userEmail: string;
  userPhoto?: string;
  badges?: Partial<Record<AgentNavScreen, number>>;
  children: React.ReactNode;
}

function SidebarContent({
  currentScreen,
  onNavigate,
  agencyName,
  userName,
  userEmail,
  badges,
  collapsed,
  onItemClick,
}: {
  currentScreen: AgentNavScreen;
  onNavigate: (screen: AgentNavScreen) => void;
  agencyName: string;
  userName: string;
  userEmail: string;
  badges?: Partial<Record<AgentNavScreen, number>>;
  collapsed?: boolean;
  onItemClick?: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className="ll-sidebar-brand"
        onClick={() => {
          window.location.href = '/';
        }}
        title="Back to Proptii Home"
      >
        <span className="flex flex-col items-start gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-2 min-w-0">
            <img src="/images/Proptii ico.png" alt="Proptii" className="ll-sidebar-brand-icon" />
            <span className="ll-sidebar-brand-title leading-none">proptii</span>
          </span>
          {!collapsed && (
            <span className="inline-flex items-center rounded-full bg-[#E8F3F8] px-2 py-0.5 font-archivo text-[10px] font-semibold uppercase tracking-wider text-[#136C9E]">
              Estate Agent
            </span>
          )}
        </span>
      </button>

      <ul className="ll-sidebar-nav">
        {NAV_ITEMS.map((item) => {
          const isActive = currentScreen === item.id;
          const badgeCount = badges?.[item.id] ?? 0;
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
                  {badgeCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-6px',
                        right: '-8px',
                        backgroundColor: item.id === 'pipeline' ? '#136C9E' : '#DC5F12',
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
                        padding: '0 4px',
                      }}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </span>
                <span className="ll-sidebar-nav-text">{item.label}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="ll-sidebar-user">
        <div className="ll-sidebar-user-name truncate">{collapsed ? userName.split(' ')[0] : agencyName}</div>
        {!collapsed && <div className="ll-sidebar-user-email truncate">{userName} · {userEmail}</div>}
      </div>
    </>
  );
}

function DesktopSidebar(props: {
  currentScreen: AgentNavScreen;
  onNavigate: (screen: AgentNavScreen) => void;
  agencyName: string;
  userName: string;
  userEmail: string;
  badges?: Partial<Record<AgentNavScreen, number>>;
}) {
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === 'collapsed';

  return (
    <div className="group peer hidden md:block" data-collapsible="icon">
      <aside
        className={`ll-sidebar fixed inset-y-0 left-0 z-20 h-[100dvh] transition-all duration-300 ease-out${
          isCollapsed ? ' is-collapsed' : ''
        }`}
        style={{
          width: isCollapsed ? 'var(--sidebar-width-collapsed)' : 'var(--sidebar-width)',
        }}
      >
        <div className="ll-sidebar-inner">
          <SidebarContent {...props} collapsed={isCollapsed} />
          <button
            type="button"
            className="ll-sidebar-collapse"
            onClick={toggleSidebar}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="h-[18px] w-[18px]" /> : <ChevronLeft className="h-[18px] w-[18px]" />}
          </button>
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

export const AgentPortalLayout: React.FC<AgentPortalLayoutProps> = ({
  currentScreen,
  onNavigate,
  onQuickAction,
  agencyName,
  userName,
  userEmail,
  userPhoto,
  badges,
  children,
}) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    const handleOpen = () => setMobileSidebarOpen(true);
    window.addEventListener('open-mobile-sidebar', handleOpen);
    return () => window.removeEventListener('open-mobile-sidebar', handleOpen);
  }, []);

  const mobileNavItems: MobileNavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutGrid className="w-5 h-5" />,
    },
    {
      id: 'pipeline',
      label: 'Pipeline',
      icon: <Kanban className="w-5 h-5" />,
      badge: badges?.pipeline ?? null,
    },
    {
      id: 'properties',
      label: 'Properties',
      icon: <Building2 className="w-5 h-5" />,
    },
    {
      id: 'clients',
      label: 'Clients',
      icon: <Users className="w-5 h-5" />,
    },
  ];

  return (
    <SidebarProvider>
      <div
        className="flex min-h-[100dvh] w-full overflow-x-clip bg-[#F4F6FB] font-nunito-sans"
        style={
          {
            '--sidebar-width': '252px',
            '--sidebar-width-collapsed': '80px',
          } as React.CSSProperties
        }
      >
        {/* Mobile Header */}
        <div className="md:hidden fixed top-0 left-0 right-0 z-40 bg-white border-b border-[#E2E8F0]">
          <MobileHeaderTopBar
            userName={userName}
            userPhoto={userPhoto}
            userRole="agent"
            title={SCREEN_TITLES[currentScreen]}
            showTitle={true}
            onOpenSidebar={() => setMobileSidebarOpen(true)}
            onOpenSettings={() => onNavigate('settings')}
            onOpenNotifications={() => onNavigate('messages')}
            unreadCount={badges?.messages ?? 0}
          />
        </div>

        <DesktopSidebar
          currentScreen={currentScreen}
          onNavigate={onNavigate}
          agencyName={agencyName}
          userName={userName}
          userEmail={userEmail}
          badges={badges}
        />

        {/* Mobile Drawer */}
        <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
          <SheetContent
            side="left"
            className="w-[280px] max-w-[85vw] h-[100dvh] p-0 z-[960] ll-sidebar ll-sidebar-mobile"
            overlayClassName="z-[950]"
          >
            <div className="ll-sidebar-inner">
              <SheetHeader className="p-0 space-y-0 text-left">
                <SheetTitle className="sr-only">Estate Agent Navigation</SheetTitle>
              </SheetHeader>
              <SidebarContent
                currentScreen={currentScreen}
                onNavigate={onNavigate}
                agencyName={agencyName}
                userName={userName}
                userEmail={userEmail}
                badges={badges}
                onItemClick={() => setMobileSidebarOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>

        {/* Single <main> Landmark */}
        <main
          className="flex-1 min-w-0 overflow-x-clip"
          style={{
            paddingBottom: isMobile ? 'calc(84px + env(safe-area-inset-bottom, 0px))' : '32px',
          }}
        >
          <div className="md:hidden h-[60px]" aria-hidden="true" />
          {children}
        </main>

        {/* Mobile Bottom Dock */}
        <MobileBottomNav
          activeTab={currentScreen}
          onTabClick={(id) => onNavigate(id as AgentNavScreen)}
          onOpenCommandSheet={() => setQuickSheetOpen(true)}
          items={mobileNavItems}
          role="landlord"
        />

        {/* Mobile Quick Actions Sheet */}
        {quickSheetOpen && (
          <div
            className="fixed inset-0 z-[1100] bg-slate-900/50 backdrop-blur-[2px] flex items-end justify-center md:hidden"
            onClick={() => setQuickSheetOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Quick Agency Actions"
          >
            <div
              className="w-full max-w-lg bg-white rounded-t-2xl border-t border-[#E2E8F0] p-5 shadow-2xl"
              style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-4" aria-hidden="true" />
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-archivo text-base font-bold text-[#1E293B]">Quick Actions</h3>
                <button
                  type="button"
                  onClick={() => setQuickSheetOpen(false)}
                  aria-label="Close quick actions"
                  className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {[
                  { id: 'new-deal' as const, label: 'Start Lettings or Sales Progression', sub: 'Add a deal to your live pipeline' },
                  { id: 'add-property' as const, label: 'Add Property (To Rent or For Sale)', sub: 'List with ownership & occupancy rules' },
                  { id: 'add-tenant' as const, label: 'Add Tenant or Rental Applicant', sub: 'Auto-fills rent & sends 5-Part Passport invite' },
                  { id: 'add-landlord' as const, label: 'Add Landlord / Property Owner', sub: 'Register owner & send agency agreement' },
                  { id: 'add-buyer' as const, label: 'Register Property Buyer', sub: 'Verify Buyer ID, funds & book viewing' },
                ].map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      setQuickSheetOpen(false);
                      onQuickAction(act.id);
                    }}
                    className="min-h-[52px] w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#E8F3F8] text-left transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#DC5F12] text-white inline-flex items-center justify-center shrink-0">
                      <Plus className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">{act.label}</div>
                      <div className="text-xs text-[#64748B] truncate">{act.sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </SidebarProvider>
  );
};

export default AgentPortalLayout;
