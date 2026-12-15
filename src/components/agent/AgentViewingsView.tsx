import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Kanban,
  KeyRound,
  LayoutGrid,
  List,
  Mail,
  Search,
  Send,
  User,
  X,
} from 'lucide-react';
import { InfoButton } from '../common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentProperty, AgentViewingRequest } from '../../types/agentPortal';
import type { AgentNavScreen } from './AgentPortalLayout';
import { AgentPageHeader } from './AgentPageHeader';
import type { ViewingBooking } from '../../services/viewingService';
import {
  ViewingCalendar,
  startOfWeekMonday,
  addDays,
  toDateKey,
} from '../../landlord_agent/src/components/viewings/ViewingCalendar';
import '../../landlord_agent/src/styles/viewingsPage.css';
import './agentPageShell.css';

interface AgentViewingsViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

type TabKey = 'requests' | 'upcoming' | 'completed' | 'calendar';

function slotParts(slot: string) {
  const [date, time] = slot.split(' at ');
  return { date: date || '', time: time || '' };
}

function formatSlotDate(slot: string) {
  const { date } = slotParts(slot);
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return slot;
  return parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function statusLabel(status: AgentViewingRequest['status']) {
  if (status === 'pending') return 'Awaiting Confirmation';
  if (status === 'upcoming') return 'Confirmed';
  if (status === 'completed') return 'Completed';
  return 'Cancelled';
}

function toBooking(viewing: AgentViewingRequest, property?: AgentProperty): ViewingBooking {
  const { date, time } = slotParts(viewing.requestedSlot);
  const street = property?.address.split(',')[0] || 'Property';
  return {
    id: viewing.id,
    userId: viewing.applicantEmail,
    propertyId: viewing.propertyId,
    property: {
      street,
      city: property?.city,
      postcode: property?.postcode,
      agent: { id: '', name: '', email: '', phone: '', company: '' },
    },
    viewingDetails: {
      date,
      time,
      preference: viewing.kind === 'sale' ? 'Sale viewing' : 'Rental viewing',
      userDetails: {
        fullName: viewing.applicantName,
        email: viewing.applicantEmail,
        phoneNumber: '',
      },
    },
    status: viewing.status === 'upcoming' ? 'confirmed' : viewing.status === 'declined' ? 'cancelled' : viewing.status === 'completed' ? 'completed' : 'pending',
    createdAt: '',
    updatedAt: '',
  };
}

export const AgentViewingsView: React.FC<AgentViewingsViewProps> = ({ onNavigate }) => {
  const { state, approveAgentViewing, declineAgentViewing } = useAgentPrototypeStore();
  const [tab, setTab] = useState<TabKey>('requests');
  const [display, setDisplay] = useState<'grid' | 'table'>('table');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'rental' | 'sale'>('all');
  const [reviewViewing, setReviewViewing] = useState<AgentViewingRequest | null>(null);
  const [noticeMessage, setNoticeMessage] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [calendarWeekStart, setCalendarWeekStart] = useState(() => startOfWeekMonday(new Date()));

  const propertyMap = useMemo(
    () => new Map(state.properties.map((property) => [property.id, property])),
    [state.properties],
  );

  const matches = (viewing: AgentViewingRequest) => {
    if (kindFilter !== 'all' && viewing.kind !== kindFilter) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    const property = propertyMap.get(viewing.propertyId);
    return (
      viewing.applicantName.toLowerCase().includes(query) ||
      viewing.applicantEmail.toLowerCase().includes(query) ||
      (property?.address || '').toLowerCase().includes(query) ||
      viewing.requestedSlot.toLowerCase().includes(query)
    );
  };

  const pending = state.viewings.filter((viewing) => viewing.status === 'pending' && matches(viewing));
  const upcoming = state.viewings.filter((viewing) => viewing.status === 'upcoming' && matches(viewing));
  const completed = state.viewings.filter(
    (viewing) => (viewing.status === 'completed' || viewing.status === 'declined') && matches(viewing),
  );
  const activeList = tab === 'requests' ? pending : tab === 'upcoming' ? upcoming : completed;

  const calendarDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(calendarWeekStart, index)),
    [calendarWeekStart],
  );
  const calendarWeekEvents = useMemo(() => {
    const keys = new Set(calendarDays.map((day) => toDateKey(day)));
    return state.viewings
      .filter((viewing) => viewing.status !== 'declined' && keys.has(slotParts(viewing.requestedSlot).date))
      .map((viewing) => toBooking(viewing, propertyMap.get(viewing.propertyId)));
  }, [calendarDays, state.viewings, propertyMap]);

  const openReview = (viewing: AgentViewingRequest) => {
    const property = propertyMap.get(viewing.propertyId);
    setNoticeMessage(
      `24-Hour Written Notice: ${state.agencyProfile.name} has received a viewing request for ${property?.address || 'your home'} on ${viewing.requestedSlot}. Please confirm if this time works for you.`,
    );
    setReviewViewing(viewing);
  };

  const handleConfirmApproval = (event: React.FormEvent) => {
    event.preventDefault();
    if (!reviewViewing) return;
    const property = propertyMap.get(reviewViewing.propertyId);
    const occupied = property?.occupancy === 'occupied' || reviewViewing.requiresResidentNotice;
    approveAgentViewing(reviewViewing.id, occupied ? noticeMessage : undefined);
    setToast(
      occupied
        ? `Sent the 24-hour written notice to the resident at ${property?.address}.`
        : `Confirmed the viewing at ${property?.address}.`,
    );
    setReviewViewing(null);
  };

  const kpis = [
    { key: 'requests' as const, title: 'Pending Requests', value: pending.length, hint: 'Awaiting your approval', icon: <Clock size={16} />, tone: 'is-amber' },
    { key: 'upcoming' as const, title: 'Upcoming / Confirmed', value: upcoming.length, hint: 'Next scheduled visits', icon: <Calendar size={16} />, tone: 'is-blue' },
    { key: 'completed' as const, title: 'Past / Completed', value: completed.length, hint: 'Finished or declined', icon: <CheckCircle2 size={16} />, tone: 'is-green' },
    { key: 'calendar' as const, title: 'This Week', value: calendarWeekEvents.length, hint: 'On the calendar', icon: <Calendar size={16} />, tone: 'is-orange' },
  ];

  return (
    <div className="w-full font-nunito-sans">
      <AgentPageHeader
        title="Viewings"
        subtitle="Confirm requests here. The slot then shows on the tenant and landlord viewings pages."
        primaryAction={{
          label: 'Open Pipeline',
          icon: <Kanban className="w-4 h-4" />,
          onClick: () => onNavigate('pipeline'),
        }}
      />
      <div className="ll-vw agent-page-shell">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="ll-vw-body">
        {toast && (
          <div className="ll-vw-feedback is-success">
            {toast}
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="ml-3">
              <X size={14} />
            </button>
          </div>
        )}

        <div className="ll-vw-kpi-grid">
          {kpis.map((card) => (
            <button
              key={card.key}
              type="button"
              className={`ll-vw-kpi${tab === card.key ? ' is-active' : ''}`}
              onClick={() => setTab(card.key)}
            >
              <div className="ll-vw-kpi-top">
                <span className="ll-vw-kpi-label">{card.title}</span>
                <span className={`ll-vw-kpi-icon ${card.tone}`}>{card.icon}</span>
              </div>
              <div className="ll-vw-kpi-value">{card.value}</div>
              <div className="ll-vw-kpi-hint">{card.hint}</div>
            </button>
          ))}
        </div>

        <div className="mb-5 flex flex-col gap-4">
          <div className="ll-vw-tabs">
            <div className="ll-vw-tabs-row" role="tablist" aria-label="Viewing sections">
              {[
                ['requests', 'Pending Requests', pending.length],
                ['upcoming', 'Upcoming', upcoming.length],
                ['completed', 'Past/Completed', completed.length],
                ['calendar', 'Calendar View', calendarWeekEvents.length],
              ].map(([id, label, count]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={`ll-vw-tab${tab === id ? ' is-active' : ''}`}
                  onClick={() => setTab(id as TabKey)}
                >
                  <span>{label}</span>
                  <span className="ll-vw-tab-count">{count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="ll-vw-toolbar">
            <div className="ll-vw-search">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search by applicant, property, or time..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search viewings"
              />
            </div>
            <div className="ll-vw-toolbar-right">
              <div className="ll-vw-filter-wrap">
                <select
                  className="ll-vw-select"
                  value={kindFilter}
                  onChange={(event) => setKindFilter(event.target.value as 'all' | 'rental' | 'sale')}
                  aria-label="Filter by track"
                >
                  <option value="all">All viewings</option>
                  <option value="rental">Rental viewings</option>
                  <option value="sale">Sale viewings</option>
                </select>
                <Filter size={14} />
              </div>
              {tab !== 'calendar' && (
                <div className="ll-vw-display" role="group" aria-label="Display style">
                  <button type="button" className={`ll-vw-display-btn${display === 'grid' ? ' is-active' : ''}`} onClick={() => setDisplay('grid')} aria-label="Grid view">
                    <LayoutGrid size={14} /> <span className="hide-sm">Grid</span>
                  </button>
                  <button type="button" className={`ll-vw-display-btn${display === 'table' ? ' is-active' : ''}`} onClick={() => setDisplay('table')} aria-label="Table view">
                    <List size={14} /> <span className="hide-sm">Table</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {tab === 'calendar' ? (
          <ViewingCalendar
            calendarMonthLabel={calendarWeekStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            calendarWeekStart={calendarWeekStart}
            setCalendarWeekStart={setCalendarWeekStart}
            calendarDays={calendarDays}
            calendarWeekEvents={calendarWeekEvents}
            onOpenEventDetail={(booking) => {
              const viewing = state.viewings.find((item) => item.id === booking.id);
              if (viewing?.status === 'pending') openReview(viewing);
            }}
            onOpenRequestModal={() => setTab('requests')}
            formatTime={(time) => time}
          />
        ) : (
          <div className="ll-vw-panel">
            {activeList.length === 0 ? (
              <div className="ll-vw-empty">
                <div className="ll-vw-empty-icon"><Mail size={24} /></div>
                <h3>{tab === 'requests' ? 'No pending requests' : 'Nothing in this tab'}</h3>
                <p>New viewing requests will appear here for approval.</p>
              </div>
            ) : display === 'table' ? (
              <div className="ll-vw-table-scroll">
                <div className="ll-vw-table-inner">
                  <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                    <div className="grid grid-cols-12 gap-4 text-sm font-semibold text-gray-700">
                      <div className="col-span-3">Property</div>
                      <div className="col-span-2">Date & time</div>
                      <div className="col-span-2">Status</div>
                      <div className="col-span-2">Applicant</div>
                      <div className="col-span-3 text-center">Actions</div>
                    </div>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {activeList.map((viewing) => {
                      const property = propertyMap.get(viewing.propertyId);
                      const occupied = property?.occupancy === 'occupied' || viewing.requiresResidentNotice;
                      return (
                        <div key={viewing.id} className="px-6 py-4">
                          <div className="grid grid-cols-12 gap-4 items-center">
                            <div className="col-span-3">
                              <h3 className="text-sm font-semibold text-gray-900 truncate">{property?.address.split(',')[0] || 'Property'}</h3>
                              <p className="text-xs text-gray-500 truncate">{viewing.kind === 'sale' ? 'Sale viewing' : 'Rental viewing'}{occupied ? ' · Lived in' : ''}</p>
                            </div>
                            <div className="col-span-2 text-xs text-gray-600">
                              <div className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatSlotDate(viewing.requestedSlot)}</div>
                              <div className="flex items-center gap-1 mt-1"><Clock className="w-3 h-3" /> {slotParts(viewing.requestedSlot).time || viewing.requestedSlot}</div>
                            </div>
                            <div className="col-span-2">
                              <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${viewing.status === 'pending' ? 'bg-orange-100 text-orange-700' : viewing.status === 'upcoming' ? 'bg-blue-100 text-blue-700' : viewing.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                {statusLabel(viewing.status)}
                              </span>
                            </div>
                            <div className="col-span-2 text-sm text-gray-900">
                              <div className="flex items-center gap-2 truncate"><User className="w-4 h-4 text-gray-400" /> {viewing.applicantName}</div>
                              <div className="flex items-center gap-2 text-xs text-gray-500 truncate mt-1"><Mail className="w-3.5 h-3.5" /> {viewing.applicantEmail}</div>
                            </div>
                            <div className="col-span-3 flex justify-center gap-2">
                              {viewing.status === 'pending' ? (
                                <>
                                  <button type="button" className="ll-vw-ghost-btn" onClick={() => declineAgentViewing(viewing.id)}>Decline</button>
                                  <button type="button" className="ll-vw-btn-cta" onClick={() => openReview(viewing)}>
                                    {occupied ? 'Send 24h notice' : 'Confirm'}
                                  </button>
                                </>
                              ) : (
                                <span className="text-xs font-semibold text-slate-500">{statusLabel(viewing.status)}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
                {activeList.map((viewing) => {
                  const property = propertyMap.get(viewing.propertyId);
                  const occupied = property?.occupancy === 'occupied' || viewing.requiresResidentNotice;
                  return (
                    <div key={viewing.id} className="bg-white border border-gray-200 rounded-lg p-4 flex flex-col">
                      <h3 className="text-sm font-semibold text-gray-900">{property?.address.split(',')[0] || 'Property'}</h3>
                      <p className="text-xs text-gray-500 mb-2">{property?.city}</p>
                      <span className={`inline-block w-fit px-2 py-1 rounded-full text-xs font-medium mb-3 ${viewing.status === 'pending' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                        {statusLabel(viewing.status)}
                      </span>
                      <p className="text-sm text-gray-600">{formatSlotDate(viewing.requestedSlot)} · {slotParts(viewing.requestedSlot).time}</p>
                      <p className="text-sm text-gray-900 mt-1">{viewing.applicantName}</p>
                      {occupied && <p className="text-xs text-amber-800 mt-2 inline-flex items-center gap-1"><KeyRound className="w-3 h-3" /> Lived in, 24-hour notice</p>}
                      {viewing.status === 'pending' && (
                        <div className="mt-auto flex gap-2 pt-3 border-t">
                          <button type="button" className="flex-1 h-10 rounded-lg bg-[#136C9E] text-white text-sm font-semibold" onClick={() => openReview(viewing)}>
                            {occupied ? 'Send 24h notice' : 'Confirm'}
                          </button>
                          <button type="button" className="h-10 px-3 rounded-lg border border-gray-300 text-sm" onClick={() => declineAgentViewing(viewing.id)} aria-label="Decline">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {reviewViewing && (() => {
        const property = propertyMap.get(reviewViewing.propertyId);
        const occupied = property?.occupancy === 'occupied' || reviewViewing.requiresResidentNotice;
        return (
          <div className="ll-vw-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setReviewViewing(null)}>
            <form className="ll-vw-modal" onClick={(event) => event.stopPropagation()} onSubmit={handleConfirmApproval}>
              <div className="ll-vw-modal-head">
                <div className="ll-vw-modal-head-copy">
                  <div className="ll-vw-modal-icon is-blue"><Calendar size={16} /></div>
                  <div>
                    <h3>Review viewing request</h3>
                    <p>{property?.address} · {reviewViewing.applicantName}</p>
                  </div>
                </div>
                <button type="button" className="ll-vw-modal-close" onClick={() => setReviewViewing(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <div className="ll-vw-modal-body">
                {occupied ? (
                  <>
                    <p className="ll-vw-modal-note">
                      <AlertTriangle size={14} /> This home is lived in. Sending the notice asks the resident to confirm the time.
                    </p>
                    <label className="ll-vw-field">
                      <span>24-hour written notice <InfoButton tipKey="occupied_24h_notice" /></span>
                      <textarea rows={4} required value={noticeMessage} onChange={(event) => setNoticeMessage(event.target.value)} />
                    </label>
                  </>
                ) : (
                  <p className="ll-vw-modal-note">
                    <KeyRound size={14} /> This home is empty. Confirming moves the viewing to Upcoming and tells {reviewViewing.applicantName}.
                  </p>
                )}
              </div>
              <div className="ll-vw-modal-footer">
                <button type="button" className="ll-vw-modal-secondary" onClick={() => setReviewViewing(null)}>Cancel</button>
                <button type="submit" className="ll-vw-modal-primary">
                  {occupied ? <Send size={16} /> : <CheckCircle2 size={16} />}
                  {occupied ? 'Send notice and approve' : 'Confirm viewing'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
        </div>
      </div>
    </div>
  );
};

export default AgentViewingsView;
