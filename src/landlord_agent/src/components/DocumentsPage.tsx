import React, { useMemo, useState } from 'react';
import { compareExpiryUtc } from '../utils/complianceExpiry';
import {
  Search,
  AlertTriangle,
  Clock,
  CheckCircle,
  FileText,
  Calendar,
  Building2,
  Download,
  Trash2,
  Archive,
  ChevronDown,
  Upload,
  LayoutGrid,
  List,
  Home,
  Users,
  FolderOpen,
  Plus,
  User,
  RefreshCw,
  Settings,
  Bell,
  Eye,
  X,
  Link2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { useIsMobile } from './ui/use-mobile';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';
import { Property, PropertyDocument, UserProfile } from '../App';
import { isPropertyArchived } from '../utils/portfolioStats';
import { isPropertyDeleted } from '../utils/deletedProperties';
import { LandlordPageEmptyShell } from './LandlordPageEmptyShell';
import { downloadPropertyDocument } from '../utils/downloadPropertyDocument';
import { getResolvedApiBaseUrl } from '../../../config/apiBaseUrl';
import { getAccessTokenForApiRequest } from '../../../services/msalAccessToken';
import { documentService, LandlordDocument } from '../services/documentService';
import { AccountVerificationPanel } from './AccountVerificationPanel';
import { MobileAccordionCard } from '../../../components/common/MobileAccordionCard';
import '../styles/documentsPage.css';
import { DateInput } from '../../../components/ui/DateInput';

interface DocumentsPageProps {
  properties: Property[];
  /** Unassigned vault documents (no property) - passed from App.tsx */
  unassignedDocuments?: LandlordDocument[];
  onViewProperty: (property: Property) => void;
  onManageDocuments?: (property: Property) => void;
  initialPropertyId?: string;
  /** Open the vault uploader (no property required) */
  onUploadToVault?: () => void;
  /** Assign an unassigned vault document to a property */
  onAssignDocument?: (documentId: string, propertyId: string) => Promise<void>;
  /** Add a document directly to a property without leaving DocumentsPage */
  onAddDocumentToProperty?: (propertyId: string, doc: Omit<PropertyDocument, 'id'>) => Promise<void> | void;
  /** Added an unassigned document to vault */
  onVaultDocumentAdded?: (doc: LandlordDocument) => void;
  /** When true, auto-opens the Upload Document modal on first render */
  openUploadOnMount?: boolean;
  /** When set, auto-opens the inspection drawer for this document ID on first render */
  openDocumentId?: string;
  /** Called after the upload modal or inspection drawer has been opened - lets parent reset the trigger flags */
  onUploadModalOpened?: () => void;
  onDeleteDocuments?: (documentIds: string[]) => void;
  onArchiveDocuments?: (documentIds: string[]) => void;
  onExportDocuments?: (format: 'json' | 'csv' | 'excel' | 'pdf', documentIds: string[]) => void;
  userProfile?: UserProfile | null;
  onAddProperty?: () => void;
  onRefresh?: () => void;
  onViewSettings?: () => void;
  onViewNotifications?: () => void;
}

interface DocumentWithProperty extends PropertyDocument {
  propertyAddress: string;
  propertyId: string;
  tenantName: string | null;
  isUnassigned?: boolean;
}

type ViewScope = 'property' | 'tenant' | 'all';
type DisplayStyle = 'grid' | 'table';
type CategoryFilter = 'all' | 'compliance' | 'contracts' | 'insurance' | 'other' | 'unassigned';
type AttachCategory =
  | 'compliance'
  | 'contract'
  | 'identity'
  | 'employment'
  | 'financial'
  | 'residential'
  | 'guarantor';

interface AttachFormState {
  title: string;
  propertyId: string;
  tenant: string;
  category: AttachCategory;
  issueDate: string;
  expiryDate: string;
}

const ATTACH_CATEGORIES: { value: AttachCategory; label: string }[] = [
  { value: 'compliance', label: 'Property Compliance' },
  { value: 'contract', label: 'Tenancy Contract' },
  { value: 'identity', label: 'Identity Record' },
  { value: 'employment', label: 'Employment Proof' },
  { value: 'financial', label: 'Financial Statement' },
  { value: 'residential', label: 'Residential History' },
  { value: 'guarantor', label: 'Guarantor Proof' },
];

const initialAttachForm: AttachFormState = {
  title: '',
  propertyId: '',
  tenant: 'Property-Wide',
  category: 'compliance',
  issueDate: new Date().toISOString().split('T')[0],
  expiryDate: '',
};

function mapAttachCategoryToDocType(cat: AttachCategory): PropertyDocument['type'] {
  switch (cat) {
    case 'compliance': return 'epc';
    case 'contract': return 'tenancy-agreement';
    default: return 'other';
  }
}

function computeDocumentStatus(expiry?: string | null): PropertyDocument['status'] {
  return compareExpiryUtc(expiry).status;
}

const CATEGORY_TYPES: Record<Exclude<CategoryFilter, 'all' | 'unassigned'>, PropertyDocument['type'][]> = {
  compliance: ['epc', 'gas-cert'],
  contracts: ['tenancy-agreement'],
  insurance: ['insurance'],
  other: ['other'],
};

function initialsFromName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function ocrCodeForDocument(document: DocumentWithProperty): string {
  const seed = `${document.id}${document.propertyId}`.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `OCR-${seed.slice(0, 4) || 'PROP'}-${seed.slice(4, 8) || 'FILE'}-GB`;
}

function statusBannerCopy(status: PropertyDocument['status']): string {
  switch (status) {
    case 'valid':
      return 'Verified & Sealed';
    case 'expiring-soon':
      return 'Expiring Soon - Review Required';
    case 'expired':
      return 'Expired - Action Required';
    default:
      return String(status);
  }
}

function propertyName(address: string): string {
  return (address.split(',')[0] || address).trim();
}

function coverUrl(property: Property): string | null {
  const cover = property.photos?.find((p) => p.isCover) || property.photos?.[0];
  return cover?.url || null;
}

function formatDocumentType(type: PropertyDocument['type']): string {
  switch (type) {
    case 'epc':
      return 'EPC Certificate';
    case 'gas-cert':
      return 'Gas Safety Certificate';
    case 'tenancy-agreement':
      return 'Tenancy Agreement';
    case 'insurance':
      return 'Insurance Policy';
    case 'other':
      return 'Other Document';
    default:
      return type;
  }
}

function categoryForType(type: PropertyDocument['type']): Exclude<CategoryFilter, 'all'> {
  if (type === 'epc' || type === 'gas-cert') return 'compliance';
  if (type === 'tenancy-agreement') return 'contracts';
  if (type === 'insurance') return 'insurance';
  return 'other';
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function getDaysUntilExpiry(expiryDate?: Date) {
  if (!expiryDate) return null;
  return compareExpiryUtc(expiryDate).daysRemaining;
}

function statusIcon(status: PropertyDocument['status']) {
  switch (status) {
    case 'expired':
      return <AlertTriangle size={14} />;
    case 'expiring-soon':
      return <Clock size={14} />;
    case 'valid':
      return <CheckCircle size={14} />;
    default:
      return <FileText size={14} />;
  }
}

function statusLabel(status: PropertyDocument['status']): string {
  return status.replace('-', ' ');
}

function complianceHealth(docs: PropertyDocument[]): number {
  if (!docs.length) return 0;
  const valid = docs.filter((d) => {
    const resolved = d.expiryDate ? compareExpiryUtc(d.expiryDate).status : d.status;
    return resolved === 'valid';
  }).length;
  return Math.round((valid / docs.length) * 100);
}

function complianceFillClass(health: number): string {
  if (health < 50) return 'is-danger';
  if (health < 80) return 'is-warn';
  return '';
}

export function DocumentsPage({
  properties,
  unassignedDocuments = [],
  onViewProperty,
  onManageDocuments,
  onUploadToVault,
  onAssignDocument,
  onAddDocumentToProperty,
  onVaultDocumentAdded,
  openUploadOnMount = false,
  openDocumentId,
  initialPropertyId,
  onUploadModalOpened,
  onDeleteDocuments,
  onArchiveDocuments,
  onExportDocuments,
  onAddProperty,
  userProfile,
  onRefresh,
  onViewSettings,
  onViewNotifications,
}: DocumentsPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<CategoryFilter>('all');
  const [propertyFilter, setPropertyFilter] = useState<string>(initialPropertyId || 'all');
  const [tenantFilter, setTenantFilter] = useState<string>('all');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState({ property: 'all', tenant: 'all', status: 'all' });
  const [viewScope, setViewScope] = useState<ViewScope>(
    initialPropertyId ? 'property' : ((properties && properties.length > 0) ? 'property' : 'all')
  );
  const [displayStyle, setDisplayStyle] = useState<DisplayStyle>('grid');
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const [showBulkActions, setShowBulkActions] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [attachStep, setAttachStep] = useState<1 | 2>(1);
  const [attachForm, setAttachForm] = useState<AttachFormState>(initialAttachForm);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [inspectionDoc, setInspectionDoc] = useState<DocumentWithProperty | null>(null);
  const [assignModalDoc, setAssignModalDoc] = useState<DocumentWithProperty | null>(null);
  const [assignTargetPropertyId, setAssignTargetPropertyId] = useState<string>('');
  const [isAssigning, setIsAssigning] = useState<boolean>(false);
  const [documentToDelete, setDocumentToDelete] = useState<{ id: string; name: string; isDrawer?: boolean } | null>(null);

  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isMobile = useIsMobile();

  const handleRefresh = () => {
    setIsRefreshing(true);
    onRefresh?.();
    window.setTimeout(() => setIsRefreshing(false), 700);
  };

  const activeProperties = useMemo(() => {
    return (properties || []).filter((p) => !isPropertyArchived(p) && !isPropertyDeleted(p.id, p.address));
  }, [properties]);

  const allDocuments = useMemo<DocumentWithProperty[]>(() => {
    const propDocs: DocumentWithProperty[] = activeProperties.flatMap((property) =>
      (property.documents || []).map((document) => ({
        ...document,
        status: document.expiryDate ? compareExpiryUtc(document.expiryDate).status : (document.status || 'valid'),
        propertyAddress: property.address,
        propertyId: property.id,
        tenantName: property.tenant?.name ?? null,
        isUnassigned: false,
      })),
    );

    const unassignedMapped: DocumentWithProperty[] = (unassignedDocuments || [])
      .filter((doc) => {
        if (!doc.propertyId) return true;
        if (isPropertyDeleted(doc.propertyId)) return false;
        if ((properties || []).some((p) => p.id === doc.propertyId && isPropertyArchived(p))) return false;
        return true;
      })
      .map((doc) => {
        const parsedExpiry = doc.expiryDate ? (doc.expiryDate instanceof Date ? doc.expiryDate : new Date(doc.expiryDate as any)) : undefined;
        return {
          id: doc.id,
          name: doc.name,
          type: (doc.type as any) || 'other',
          url: doc.url,
          issueDate: doc.issueDate instanceof Date ? doc.issueDate : new Date(doc.issueDate as any),
          expiryDate: parsedExpiry,
          status: parsedExpiry ? compareExpiryUtc(parsedExpiry).status : (doc.status || 'valid'),
          propertyAddress: 'Unassigned (Vault)',
          propertyId: '',
          tenantName: null,
          isUnassigned: true,
        };
      });

    return [...propDocs, ...unassignedMapped];
  }, [activeProperties, unassignedDocuments, properties]);

  const tenantOptions = useMemo(() => {
    const names = new Set<string>();
    activeProperties.forEach((p) => {
      if (p.tenant?.name) names.add(p.tenant.name);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [activeProperties]);

  type FilterKey = 'property' | 'tenant' | 'status';
  const activeFilterCount = [propertyFilter, tenantFilter, statusFilter].filter((v) => v !== 'all').length;

  const applyStatusFilter = (nextStatus: string) => {
    setStatusFilter(nextStatus);
    if (nextStatus === 'expiring-soon' || nextStatus === 'expired') {
      setTypeFilter('all');
    }
  };

  const openFilterSheet = () => {
    setDraftFilters({ property: propertyFilter, tenant: tenantFilter, status: statusFilter });
    setFilterSheetOpen(true);
  };

  const applyDraftFilters = () => {
    setPropertyFilter(draftFilters.property);
    setTenantFilter(draftFilters.tenant);
    applyStatusFilter(draftFilters.status);
    setFilterSheetOpen(false);
  };

  const renderFilterSelects = (
    values: Record<FilterKey, string>,
    onChange: (key: FilterKey, value: string) => void,
  ) => (
    <>
      <select
        className="ll-docs-select"
        value={values.property}
        onChange={(e) => onChange('property', e.target.value)}
        aria-label="Filter by property"
      >
        <option value="all">
          All Properties ({activeProperties.length} Properties)
        </option>
        {activeProperties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.address}
          </option>
        ))}
      </select>

      <select
        className="ll-docs-select"
        value={values.tenant}
        onChange={(e) => onChange('tenant', e.target.value)}
        aria-label="Filter by tenant"
      >
        <option value="all">All Tenants / Clients</option>
        {tenantOptions.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>

      <select
        className="ll-docs-select"
        value={values.status}
        onChange={(e) => onChange('status', e.target.value)}
        aria-label="Filter by status"
      >
        <option value="all">All Audit Statuses</option>
        <option value="valid">Valid</option>
        <option value="expiring-soon">Expiring Soon</option>
        <option value="expired">Expired / Action Required</option>
      </select>
    </>
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: allDocuments.length,
      compliance: 0,
      contracts: 0,
      insurance: 0,
      other: 0,
      unassigned: 0,
    };
    allDocuments.forEach((doc) => {
      counts[categoryForType(doc.type)] += 1;
      if (doc.isUnassigned || !doc.propertyId) {
        counts.unassigned += 1;
      }
    });
    return counts;
  }, [allDocuments]);

  const filteredDocuments = useMemo(() => {
    return allDocuments.filter((document) => {
      const haystack = [
        document.name,
        document.propertyAddress,
        document.type,
        document.tenantName || '',
      ]
        .join(' ')
        .toLowerCase();
      const matchesSearch = !searchTerm || haystack.includes(searchTerm.toLowerCase());

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'valid' && document.status === 'valid') ||
        (statusFilter === 'expiring-soon' && document.status === 'expiring-soon') ||
        (statusFilter === 'expired' && document.status === 'expired');

      const matchesType =
        typeFilter === 'all' ||
        (typeFilter === 'unassigned' && (document.isUnassigned || !document.propertyId)) ||
        (typeFilter !== 'unassigned' && CATEGORY_TYPES[typeFilter as Exclude<CategoryFilter, 'all' | 'unassigned'>]?.includes(document.type));

      const matchesProperty =
        propertyFilter === 'all' ||
        (propertyFilter === 'unassigned' && (document.isUnassigned || !document.propertyId)) ||
        document.propertyId === propertyFilter;

      const matchesTenant =
        tenantFilter === 'all' || document.tenantName === tenantFilter;

      return matchesSearch && matchesStatus && matchesType && matchesProperty && matchesTenant;
    });
  }, [allDocuments, searchTerm, statusFilter, typeFilter, propertyFilter, tenantFilter]);

  const filteredProperties = useMemo(() => {
    const ids = new Set(filteredDocuments.map((d) => d.propertyId));
    // Include properties with zero docs only when no filters are narrowing results
    const filtersIdle =
      !searchTerm &&
      statusFilter === 'all' &&
      typeFilter === 'all' &&
      propertyFilter === 'all' &&
      tenantFilter === 'all';

    if (filtersIdle) return activeProperties;

    return activeProperties.filter((p) => {
      if (propertyFilter !== 'all' && p.id !== propertyFilter) return false;
      if (tenantFilter !== 'all' && p.tenant?.name !== tenantFilter) return false;
      return ids.has(p.id);
    });
  }, [
    activeProperties,
    filteredDocuments,
    searchTerm,
    statusFilter,
    typeFilter,
    propertyFilter,
    tenantFilter,
  ]);

  const filteredTenants = useMemo(() => {
    return filteredProperties
      .filter((p) => p.tenant)
      .map((p) => ({
        property: p,
        tenant: p.tenant!,
        docs: filteredDocuments.filter((d) => d.propertyId === p.id),
      }));
  }, [filteredProperties, filteredDocuments]);

  const toggleDocumentSelection = (documentId: string) => {
    setSelectedDocuments((prev) =>
      prev.includes(documentId) ? prev.filter((id) => id !== documentId) : [...prev, documentId],
    );
  };

  const selectAllDocuments = () => {
    if (selectedDocuments.length === filteredDocuments.length) {
      setSelectedDocuments([]);
    } else {
      setSelectedDocuments(filteredDocuments.map((doc) => doc.id));
    }
  };

  const clearSelection = () => {
    setSelectedDocuments([]);
    setShowBulkActions(false);
  };

  const handleBulkDelete = () => {
    if (onDeleteDocuments) {
      onDeleteDocuments(selectedDocuments);
      clearSelection();
    }
  };

  const handleBulkArchive = () => {
    if (onArchiveDocuments) {
      onArchiveDocuments(selectedDocuments);
      clearSelection();
    }
  };

  const handleBulkExport = (format: 'json' | 'csv' | 'excel' | 'pdf') => {
    if (onExportDocuments) {
      onExportDocuments(format, selectedDocuments);
    }
  };

  React.useEffect(() => {
    setShowBulkActions(selectedDocuments.length > 0);
  }, [selectedDocuments]);

  const documentStats = useMemo(() => {
    const total = allDocuments.length;
    const expired = allDocuments.filter((doc) => doc.status === 'expired').length;
    const expiringSoon = allDocuments.filter((doc) => doc.status === 'expiring-soon').length;
    const valid = allDocuments.filter((doc) => doc.status === 'valid').length;
    const propertiesDocumented = activeProperties.filter((p) => (p.documents || []).length > 0)
      .length;
    const tenantsTracked = activeProperties.filter((p) => p.tenant).length;
    const actionsNeeded = expired + expiringSoon;
    const compliancePct =
      total > 0 ? Math.round((valid / total) * 100) : propertiesDocumented > 0 ? 100 : 0;

    return {
      total,
      expired,
      expiringSoon,
      valid,
      propertiesDocumented,
      tenantsTracked,
      actionsNeeded,
      compliancePct,
    };
  }, [allDocuments, activeProperties]);

  const hasActiveFilters =
    Boolean(searchTerm) ||
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    propertyFilter !== 'all' ||
    tenantFilter !== 'all';

  const resetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTypeFilter('all');
    setPropertyFilter('all');
    setTenantFilter('all');
  };

  const openAttachFlow = (property?: Property) => {
    const list = activeProperties;
    const target =
      property ||
      (propertyFilter && propertyFilter !== 'all' ? list.find((p) => p.id === propertyFilter) : undefined) ||
      (initialPropertyId ? list.find((p) => p.id === initialPropertyId) : undefined) ||
      (list.length === 1 ? list[0] : undefined);
    setAttachForm({
      ...initialAttachForm,
      propertyId: target?.id || '',
      tenant: target?.tenant?.name || 'Property-Wide',
      issueDate: new Date().toISOString().split('T')[0],
      expiryDate: '',
    });
    setAttachStep(1);
    setSelectedFile(null);
    setUploadError(null);
    setIsUploadingFile(false);
    setAttachModalOpen(true);
  };

  const handleManagePropertyDocuments = (property: Property) => {
    setPropertyFilter(property.id);
    setViewScope('property');
    onManageDocuments?.(property);
  };

  const closeAttachModal = () => {
    setAttachModalOpen(false);
    setAttachStep(1);
    setAttachForm(initialAttachForm);
    setSelectedFile(null);
    setUploadError(null);
    setIsUploadingFile(false);
  };

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
    setUploadError(null);
    if (!attachForm.title || attachForm.title.trim() === '') {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setAttachForm((prev) => ({ ...prev, title: cleanName }));
    }
  };

  const handlePerformUpload = async () => {
    if (!selectedFile) {
      setUploadError('Please choose a file to upload.');
      return;
    }
    setIsUploadingFile(true);
    setUploadError(null);
    try {
      const apiBase = getResolvedApiBaseUrl();
      const fd = new FormData();
      fd.append('file', selectedFile, selectedFile.name);
      fd.append('folder', 'properties/documents');
      const token = await getAccessTokenForApiRequest().catch(() => null);
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${apiBase}/storage/upload`, { method: 'POST', headers, body: fd });
      if (!res.ok) throw new Error(`Storage upload failed (${res.status})`);
      const data = await res.json();
      if (!data.url) throw new Error('No file URL returned from upload');

      const docTitle = attachForm.title.trim() || selectedFile.name;
      const docType = mapAttachCategoryToDocType(attachForm.category);
      const issueDate = attachForm.issueDate ? new Date(attachForm.issueDate) : new Date();
      const expiryDate = attachForm.expiryDate ? new Date(attachForm.expiryDate) : undefined;
      const status = computeDocumentStatus(attachForm.expiryDate);

      if (attachForm.propertyId) {
        if (onAddDocumentToProperty) {
          await onAddDocumentToProperty(attachForm.propertyId, {
            name: docTitle,
            type: docType,
            url: data.url,
            issueDate,
            expiryDate,
            status,
          });
        }
      } else {
        const created = await documentService.createDocument({
          name: docTitle,
          type: docType,
          url: data.url,
          issueDate,
          expiryDate: expiryDate ?? null,
          propertyId: null,
        });
        if (onVaultDocumentAdded) {
          onVaultDocumentAdded(created);
        }
      }

      closeAttachModal();
    } catch (err: any) {
      console.error('[DocumentsPage] Upload error:', err);
      setUploadError(err?.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploadingFile(false);
    }
  };

  const openInspectionDrawer = (document: DocumentWithProperty) => {
    setShareFeedback(null);
    setInspectionDoc(document);
  };

  const closeInspectionDrawer = () => {
    setInspectionDoc(null);
    setShareFeedback(null);
  };

  const openAssignModal = (doc: DocumentWithProperty) => {
    setAssignModalDoc(doc);
    setAssignTargetPropertyId((activeProperties && activeProperties[0]?.id) || '');
  };

  const closeAssignModal = () => {
    setAssignModalDoc(null);
    setAssignTargetPropertyId('');
    setIsAssigning(false);
  };

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalDoc || !assignTargetPropertyId || !onAssignDocument) return;
    setIsAssigning(true);
    try {
      await onAssignDocument(assignModalDoc.id, assignTargetPropertyId);
      closeAssignModal();
      if (inspectionDoc && inspectionDoc.id === assignModalDoc.id) {
        closeInspectionDrawer();
      }
    } catch (err) {
      console.error('Failed to assign document:', err);
    } finally {
      setIsAssigning(false);
    }
  };

  // Auto-open the upload modal when navigated here via the Dashboard upload CTA
  React.useEffect(() => {
    if (openUploadOnMount) {
      openAttachFlow();
      onUploadModalOpened?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openUploadOnMount]);

  // Auto-open the inspection drawer when navigated here via a Dashboard document chip
  React.useEffect(() => {
    if (!openDocumentId) return;
    const timer = setTimeout(() => {
      const doc = allDocuments.find(d => d.id === openDocumentId);
      if (doc) {
        openInspectionDrawer(doc);
        onUploadModalOpened?.();
      }
    }, 50);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDocumentId, allDocuments]);

  // Auto-focus property when navigated here via an external screen or initialPropertyId
  React.useEffect(() => {
    if (initialPropertyId) {
      setPropertyFilter(initialPropertyId);
      setViewScope('property');
      onUploadModalOpened?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPropertyId]);

  const handleShareDocument = async (document: DocumentWithProperty) => {
    const shareTarget = document.url?.trim() || `${document.name} · ${document.propertyAddress}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareTarget);
        setShareFeedback('Link copied to clipboard');
      } else {
        setShareFeedback('Share link ready');
      }
    } catch {
      setShareFeedback('Unable to copy link');
    }
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  const getPropertyByDocument = (propertyId: string) =>
    properties.find((p) => p.id === propertyId);

  const documentRowKey = (document: DocumentWithProperty) =>
    `${document.propertyId}-${document.id}`;

  const handleDownloadDocument = async (document: DocumentWithProperty) => {
    const key = documentRowKey(document);
    if (!document.url?.trim()) return;
    setDownloadingKey(key);
    try {
      await downloadPropertyDocument(document.url, document.name);
    } catch (e) {
      console.error('Document download failed:', e);
    } finally {
      setDownloadingKey(null);
    }
  };

  if (!userProfile) {
    return <LandlordPageEmptyShell page="documents" variant="guest" />;
  }


  const effectiveDisplay: DisplayStyle = isMobile && viewScope === 'all' ? 'grid' : displayStyle;
  const vaultEmpty = allDocuments.length === 0 && !hasActiveFilters;
  const hasMatchingUnassigned = filteredDocuments.some((d) => d.isUnassigned || !d.propertyId);
  const filterEmpty =
    !vaultEmpty &&
    ((viewScope === 'all' && filteredDocuments.length === 0) ||
      (viewScope === 'property' && filteredProperties.length === 0 && !hasMatchingUnassigned) ||
      (viewScope === 'tenant' && filteredTenants.length === 0 && !hasMatchingUnassigned));

  const renderBulkBar = () =>
    showBulkActions && selectedDocuments.length > 0 ? (
      <div className="ll-docs-bulk">
        <div className="ll-docs-bulk-left">
          <span>
            {selectedDocuments.length} document{selectedDocuments.length > 1 ? 's' : ''} selected
          </span>
          <button type="button" className="ll-docs-ghost-btn" onClick={clearSelection}>
            Clear Selection
          </button>
          <button type="button" className="ll-docs-ghost-btn" onClick={selectAllDocuments}>
            {selectedDocuments.length === filteredDocuments.length ? 'Deselect all' : 'Select all'}
          </button>
        </div>
        <div className="ll-docs-bulk-actions">
          {onArchiveDocuments && (
            <button type="button" className="ll-docs-ghost-btn" onClick={handleBulkArchive}>
              <Archive size={14} />
              Archive
            </button>
          )}
          {onExportDocuments && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="ll-docs-ghost-btn">
                  <Download size={14} />
                  Export
                  <ChevronDown size={14} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => handleBulkExport('json')}>
                  Export as JSON
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleBulkExport('csv')}>
                  Export as CSV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleBulkExport('excel')}>
                  Export as Excel
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleBulkExport('pdf')}>
                  Export as PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {onDeleteDocuments && (
            <button type="button" className="ll-docs-danger-btn" onClick={handleBulkDelete}>
              <Trash2 size={14} />
              Delete
            </button>
          )}
        </div>
      </div>
    ) : null;

  const renderDocumentTable = (docs: DocumentWithProperty[] = filteredDocuments) => (
    <>
      <div className="ll-docs-table-wrap hidden md:block">
        <div className="ll-docs-table-scroll">
          <table className="ll-docs-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>
                  <input
                    type="checkbox"
                    className="ll-docs-check"
                    checked={
                      docs.length > 0 && docs.every((d) => selectedDocuments.includes(d.id))
                    }
                    onChange={() => {
                      const allSelected = docs.length > 0 && docs.every((d) => selectedDocuments.includes(d.id));
                      if (allSelected) {
                        setSelectedDocuments((prev) =>
                          prev.filter((id) => !docs.some((d) => d.id === id)),
                        );
                      } else {
                        setSelectedDocuments((prev) =>
                          Array.from(new Set([...prev, ...docs.map((d) => d.id)])),
                        );
                      }
                    }}
                    aria-label="Select all documents"
                  />
                </th>
                <th>Document / File</th>
                <th>Attached Property</th>
                <th>Attached Tenant</th>
                <th>Category</th>
                <th>Validity / Upload</th>
                <th>Audit Status</th>
                <th className="is-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((document) => {
                const property = getPropertyByDocument(document.propertyId);
                const daysUntilExpiry = getDaysUntilExpiry(document.expiryDate);
                const isUnassignedDoc = document.isUnassigned || !document.propertyId;
                return (
                  <tr
                    key={documentRowKey(document)}
                    className={selectedDocuments.includes(document.id) ? 'is-selected' : ''}
                  >
                    <td>
                      <input
                        type="checkbox"
                        className="ll-docs-check"
                        checked={selectedDocuments.includes(document.id)}
                        onChange={() => toggleDocumentSelection(document.id)}
                        aria-label={`Select ${document.name}`}
                      />
                    </td>
                    <td>
                      <div className="ll-docs-table-doc">
                        {statusIcon(document.status)}
                        <span title={document.name}>{document.name}</span>
                      </div>
                    </td>
                    <td>
                      {isUnassignedDoc ? (
                        <span
                          className="ll-docs-chip"
                          style={{
                            color: 'var(--amber-11, #d97706)',
                            background: 'var(--amber-3, #fef3c7)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Link2 size={12} />
                          Unassigned Vault
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="ll-docs-prop-btn"
                          onClick={() => property && onViewProperty(property)}
                        >
                          <Building2 size={14} />
                          <span>{document.propertyAddress}</span>
                        </button>
                      )}
                    </td>
                    <td>{document.tenantName || '-'}</td>
                    <td>{formatDocumentType(document.type)}</td>
                    <td>
                      <div className="ll-docs-date">
                        <Calendar size={13} />
                        <span>{formatDate(document.issueDate)}</span>
                      </div>
                      {document.expiryDate && (
                        <div className="ll-docs-date" style={{ marginTop: 4 }}>
                          <span
                            className={
                              daysUntilExpiry != null && daysUntilExpiry < 0
                                ? 'is-danger'
                                : daysUntilExpiry != null && daysUntilExpiry < 30
                                  ? 'is-warn'
                                  : undefined
                            }
                          >
                            Exp {formatDate(document.expiryDate)}
                            {daysUntilExpiry != null
                              ? daysUntilExpiry < 0
                                ? ' (Expired)'
                                : ` (${daysUntilExpiry}d)`
                              : ''}
                          </span>
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`ll-docs-status-pill is-${document.status}`}>
                        {statusLabel(document.status)}
                      </span>
                    </td>
                    <td className="is-right">
                      <div className="ll-docs-row-actions">
                        {isUnassignedDoc && onAssignDocument && (
                          <button
                            type="button"
                            className="ll-docs-icon-btn"
                            title="Assign to Property"
                            style={{ color: 'var(--primary-color, #2563eb)' }}
                            onClick={() => openAssignModal(document)}
                          >
                            <Link2 size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="ll-docs-icon-btn"
                          title="Inspect document"
                          onClick={() => openInspectionDrawer(document)}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          className="ll-docs-icon-btn"
                          title="Download"
                          disabled={
                            !document.url?.trim() || downloadingKey === documentRowKey(document)
                          }
                          onClick={() => handleDownloadDocument(document)}
                        >
                          <Download size={15} />
                        </button>
                        {!isUnassignedDoc && (
                          <button
                            type="button"
                            className="ll-docs-icon-btn"
                            title="Manage documents"
                            onClick={() => {
                              if (property) {
                                handleManagePropertyDocuments(property);
                              }
                            }}
                          >
                            <FolderOpen size={15} />
                          </button>
                        )}
                        {onDeleteDocuments && (
                          <button
                            type="button"
                            className="ll-docs-icon-btn"
                            title="Delete document"
                            style={{ color: '#ef4444' }}
                            onClick={() => {
                              setDocumentToDelete({ id: document.id, name: document.name });
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="md:hidden mob-accordion-container space-y-3">
        {docs.map((document) => {
          const property = getPropertyByDocument(document.propertyId);
          const daysUntilExpiry = getDaysUntilExpiry(document.expiryDate);
          const isUnassignedDoc = document.isUnassigned || !document.propertyId;
          const statusVariant =
            document.status === 'valid'
              ? 'success'
              : document.status === 'expired'
                ? 'danger'
                : 'warning';

          return (
            <MobileAccordionCard
              key={documentRowKey(document)}
              initials={initialsFromName(document.name || 'DOC')}
              title={document.name}
              subtitle={isUnassignedDoc ? 'Unassigned Vault' : document.propertyAddress || 'No Property'}
              statusBadge={{
                label: statusLabel(document.status),
                variant: statusVariant,
              }}
              metrics={[
                { label: 'Category', value: formatDocumentType(document.type) },
                { label: 'Issued', value: formatDate(document.issueDate) },
                {
                  label: 'Expiry',
                  value: document.expiryDate
                    ? `${formatDate(document.expiryDate)}${
                        daysUntilExpiry != null
                          ? daysUntilExpiry < 0
                            ? ' (Expired)'
                            : ` (${daysUntilExpiry}d)`
                          : ''
                      }`
                    : '-',
                },
                { label: 'Tenant', value: document.tenantName || '-' },
              ]}
              actions={
                <div className="flex items-center gap-2 w-full pt-1">
                  <button
                    type="button"
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center gap-1.5"
                    onClick={() => openInspectionDrawer(document)}
                  >
                    <Eye size={14} />
                    Inspect
                  </button>
                  <button
                    type="button"
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-[#DC5F12]/10 text-[#DC5F12] flex items-center justify-center gap-1.5"
                    disabled={!document.url?.trim() || downloadingKey === documentRowKey(document)}
                    onClick={() => handleDownloadDocument(document)}
                  >
                    <Download size={14} />
                    Download
                  </button>
                  {isUnassignedDoc && onAssignDocument && (
                    <button
                      type="button"
                      className="py-2 px-3 text-xs font-semibold rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center gap-1"
                      onClick={() => openAssignModal(document)}
                    >
                      <Link2 size={14} />
                      Assign
                    </button>
                  )}
                  {onDeleteDocuments && (
                    <button
                      type="button"
                      className="p-2 text-xs font-semibold rounded-lg bg-red-50 text-red-600 flex items-center justify-center"
                      onClick={() => setDocumentToDelete({ id: document.id, name: document.name })}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              }
            >
              <div className="space-y-2 text-xs text-slate-600 pt-1">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">File ID / Code</span>
                  <span className="font-nunito-sans text-slate-700">{ocrCodeForDocument(document)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Verification</span>
                  <span className="font-medium text-slate-700">{statusBannerCopy(document.status)}</span>
                </div>
                {!isUnassignedDoc && property && (
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Property Action</span>
                    <button
                      type="button"
                      className="text-xs text-[#DC5F12] font-semibold hover:underline"
                      onClick={() => onViewProperty(property)}
                    >
                      View Property Details →
                    </button>
                  </div>
                )}
              </div>
            </MobileAccordionCard>
          );
        })}
      </div>
    </>
  );

  const renderDocumentGrid = (docs: DocumentWithProperty[] = filteredDocuments) => (
    <div className="ll-docs-file-grid">
      {docs.map((document) => {
        const property = getPropertyByDocument(document.propertyId);
        const daysUntilExpiry = getDaysUntilExpiry(document.expiryDate);
        const isUnassignedDoc = document.isUnassigned || !document.propertyId;
        return (
          <div
            key={documentRowKey(document)}
            className={`ll-docs-file-card${selectedDocuments.includes(document.id) ? ' is-selected' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => openInspectionDrawer(document)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openInspectionDrawer(document);
              }
            }}
          >
            <div className="ll-docs-file-card-top" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                className="ll-docs-check"
                checked={selectedDocuments.includes(document.id)}
                onChange={() => toggleDocumentSelection(document.id)}
                aria-label={`Select ${document.name}`}
              />
              <div className="ll-docs-file-card-body" style={{ flex: 1, minWidth: 0 }}>
                <strong title={document.name}>{document.name}</strong>
                <span className={`ll-docs-status-pill is-${document.status}`}>
                  {statusLabel(document.status)}
                </span>
              </div>
            </div>
            <div className="ll-docs-file-card-body">
              {isUnassignedDoc ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span
                    className="ll-docs-chip"
                    style={{
                      color: 'var(--amber-11, #d97706)',
                      background: 'var(--amber-3, #fef3c7)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Link2 size={12} />
                    Unassigned Vault
                  </span>
                  {onAssignDocument && (
                    <button
                      type="button"
                      className="ll-docs-ghost-btn"
                      style={{ fontSize: '11px', padding: '2px 8px', height: 'auto', color: 'var(--primary-color, #2563eb)' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openAssignModal(document);
                      }}
                    >
                      Assign
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="ll-docs-prop-btn"
                  onClick={() => property && onViewProperty(property)}
                >
                  <Building2 size={14} />
                  <span>{document.propertyAddress}</span>
                </button>
              )}
              <div>Type: {formatDocumentType(document.type)}</div>
              <div>Issued: {formatDate(document.issueDate)}</div>
              <div>
                Expiry:{' '}
                {document.expiryDate
                  ? `${formatDate(document.expiryDate)}${
                      daysUntilExpiry != null
                        ? daysUntilExpiry < 0
                          ? ' (Expired)'
                          : ` (${daysUntilExpiry}d)`
                        : ''
                    }`
                  : 'No expiry'}
              </div>
              {document.tenantName && <div>Tenant: {document.tenantName}</div>}
            </div>
            <div className="ll-docs-file-card-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="ll-docs-ghost-btn"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => openInspectionDrawer(document)}
              >
                <Eye size={14} />
                Inspect
              </button>
              <button
                type="button"
                className="ll-docs-ghost-btn"
                style={{ flex: 1, justifyContent: 'center' }}
                disabled={!document.url?.trim() || downloadingKey === documentRowKey(document)}
                onClick={() => handleDownloadDocument(document)}
              >
                <Download size={14} />
                Download
              </button>
              {isUnassignedDoc ? (
                onAssignDocument && (
                  <button
                    type="button"
                    className="ll-docs-icon-btn"
                    title="Assign to Property"
                    style={{ color: 'var(--primary-color, #2563eb)' }}
                    onClick={() => openAssignModal(document)}
                  >
                    <Link2 size={15} />
                  </button>
                )
              ) : (
                <button
                  type="button"
                  className="ll-docs-icon-btn"
                  title="Manage documents"
                  onClick={() => {
                    if (property) {
                      handleManagePropertyDocuments(property);
                    }
                  }}
                >
                  <FolderOpen size={15} />
                </button>
              )}
              {onDeleteDocuments && (
                <button
                  type="button"
                  className="ll-docs-icon-btn"
                  title="Delete document"
                  style={{ color: '#ef4444' }}
                  onClick={() => {
                    setDocumentToDelete({ id: document.id, name: document.name });
                  }}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderPropertyCards = () => (
    <div className="ll-docs-card-grid">
      {filteredProperties.map((property) => {
        const docs = filteredDocuments.filter((d) => d.propertyId === property.id);
        const allPropDocs = property.documents || [];
        const health = complianceHealth(allPropDocs);
        const thumb = coverUrl(property);
        const alertDoc = allPropDocs.find(
          (d) => d.status === 'expired' || d.status === 'expiring-soon',
        );
        return (
          <article key={property.id} className="ll-docs-card">
            <div className="ll-docs-card-top">
              <div className="ll-docs-card-identity">
                {thumb ? (
                  <img src={thumb} alt="" className="ll-docs-card-thumb" />
                ) : (
                  <div className="ll-docs-card-thumb is-placeholder">
                    <Building2 size={22} />
                  </div>
                )}
                <div>
                  <h3>{propertyName(property.address)}</h3>
                  <p>{property.address}</p>
                  <div className="ll-docs-card-meta">
                    {property.tenant?.name && (
                      <span className="ll-docs-chip">
                        <User size={11} />
                        {property.tenant.name}
                      </span>
                    )}
                    <span className="ll-docs-rent">£{property.rent.toLocaleString()}/mo</span>
                  </div>
                </div>
              </div>
              <span
                className={`ll-docs-status-pill is-${
                  alertDoc?.status === 'expired'
                    ? 'expired'
                    : alertDoc?.status === 'expiring-soon'
                      ? 'expiring-soon'
                      : property.status === 'occupied'
                        ? 'occupied'
                        : 'vacant'
                }`}
              >
                {alertDoc
                  ? statusLabel(alertDoc.status)
                  : property.status === 'occupied'
                    ? 'Occupied'
                    : property.status === 'under-renovation'
                      ? 'Renovation'
                      : 'Vacant'}
              </span>
            </div>

            <div className="ll-docs-compliance">
              <div className="ll-docs-compliance-head">
                <span>Attached Documents & Compliance</span>
                <span>
                  {allPropDocs.length} Document{allPropDocs.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="ll-docs-compliance-track">
                <div
                  className={`ll-docs-compliance-fill ${complianceFillClass(health)}`}
                  style={{ width: `${health}%` }}
                />
              </div>
            </div>

            <div className="ll-docs-file-list">
              <div className="ll-docs-file-list-label">
                Attached Files ({docs.length}
                {hasActiveFilters && docs.length !== allPropDocs.length
                  ? ` of ${allPropDocs.length}`
                  : ''}
                )
              </div>
              {docs.length === 0 ? (
                <div className="ll-docs-file-row">
                  <span className="ll-docs-file-row-name">
                    <FileText size={14} />
                    <span>No matching files</span>
                  </span>
                </div>
              ) : (
                docs.slice(0, 4).map((doc) => (
                  <button
                    key={documentRowKey(doc)}
                    type="button"
                    className="ll-docs-file-row is-clickable"
                    onClick={() => openInspectionDrawer(doc)}
                  >
                    <div className="ll-docs-file-row-name">
                      {statusIcon(doc.status)}
                      <span title={doc.name}>{doc.name}</span>
                    </div>
                    <span className={`ll-docs-status-pill is-${doc.status}`}>
                      {statusLabel(doc.status)}
                    </span>
                  </button>
                ))
              )}
              {docs.length > 4 && (
                <div className="ll-docs-file-row">
                  <span className="ll-docs-file-row-name">
                    <span>+{docs.length - 4} more</span>
                  </span>
                </div>
              )}
            </div>

            <div className="ll-docs-card-footer">
              <button
                type="button"
                className="ll-docs-link-btn"
                onClick={() => openAttachFlow(property)}
              >
                <Plus size={14} />
                Attach File
              </button>
              <button
                type="button"
                className="ll-docs-link-btn is-muted"
                onClick={() => onViewProperty(property)}
              >
                <Building2 size={14} />
                View Property
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );

  const renderPropertyTable = () => (
    <>
      <div className="ll-docs-table-wrap hidden md:block">
        <div className="ll-docs-table-scroll">
          <table className="ll-docs-table">
            <thead>
              <tr>
                <th>Property / Address</th>
                <th>Primary Tenant</th>
                <th>Rent / Status</th>
                <th>Compliance Health</th>
                <th>Attached Files</th>
                <th>Alert Status</th>
                <th className="is-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProperties.map((property) => {
                const allPropDocs = property.documents || [];
                const docs = filteredDocuments.filter((d) => d.propertyId === property.id);
                const health = complianceHealth(allPropDocs);
                const thumb = coverUrl(property);
                const alertDoc = allPropDocs.find(
                  (d) => d.status === 'expired' || d.status === 'expiring-soon',
                );
                return (
                  <tr key={property.id}>
                    <td>
                      <div className="ll-docs-card-identity">
                        {thumb ? (
                          <img src={thumb} alt="" className="ll-docs-card-thumb" style={{ width: 40, height: 40 }} />
                        ) : (
                          <div
                            className="ll-docs-card-thumb is-placeholder"
                            style={{ width: 40, height: 40 }}
                          >
                            <Building2 size={16} />
                          </div>
                        )}
                        <div>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>
                            {propertyName(property.address)}
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>{property.address}</div>
                        </div>
                      </div>
                    </td>
                    <td>{property.tenant?.name || '-'}</td>
                    <td>
                      <div style={{ fontWeight: 700 }}>£{property.rent.toLocaleString()}/mo</div>
                      <div style={{ fontSize: 11, color: '#64748b', textTransform: 'capitalize' }}>
                        {property.status.replace('-', ' ')}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>{health}%</div>
                      <div className="ll-docs-compliance-track" style={{ width: 80 }}>
                        <div
                          className={`ll-docs-compliance-fill ${complianceFillClass(health)}`}
                          style={{ width: `${health}%` }}
                        />
                      </div>
                    </td>
                    <td>
                      {docs.length}
                      {hasActiveFilters && docs.length !== allPropDocs.length
                        ? ` / ${allPropDocs.length}`
                        : ''}
                    </td>
                    <td>
                      {alertDoc ? (
                        <span className={`ll-docs-status-pill is-${alertDoc.status}`}>
                          {statusLabel(alertDoc.status)}
                        </span>
                      ) : (
                        <span className="ll-docs-status-pill is-valid">Healthy</span>
                      )}
                    </td>
                    <td className="is-right">
                      <div className="ll-docs-row-actions">
                        <button
                          type="button"
                          className="ll-docs-icon-btn"
                          title="Attach document"
                          onClick={() => openAttachFlow(property)}
                        >
                          <Upload size={15} />
                        </button>
                        <button
                          type="button"
                          className="ll-docs-icon-btn"
                          title="Manage documents"
                          onClick={() => {
                            setPropertyFilter(property.id);
                            setViewScope('all');
                            onManageDocuments?.(property);
                          }}
                        >
                          <FolderOpen size={15} />
                        </button>
                        <button
                          type="button"
                          className="ll-docs-icon-btn"
                          title="View property"
                          onClick={() => onViewProperty(property)}
                        >
                          <Building2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="md:hidden mob-accordion-container space-y-3">
        {filteredProperties.map((property) => {
          const allPropDocs = property.documents || [];
          const docs = filteredDocuments.filter((d) => d.propertyId === property.id);
          const health = complianceHealth(allPropDocs);
          const alertDoc = allPropDocs.find(
            (d) => d.status === 'expired' || d.status === 'expiring-soon',
          );
          const statusVariant =
            alertDoc?.status === 'expired'
              ? 'danger'
              : alertDoc?.status === 'expiring-soon'
                ? 'warning'
                : 'success';

          return (
            <MobileAccordionCard
              key={property.id}
              initials={initialsFromName(propertyName(property.address))}
              title={propertyName(property.address)}
              subtitle={property.address}
              statusBadge={{
                label: alertDoc ? statusLabel(alertDoc.status) : 'Healthy',
                variant: statusVariant,
              }}
              metrics={[
                { label: 'Health', value: `${health}%` },
                { label: 'Rent', value: `£${property.rent.toLocaleString()}/mo` },
                { label: 'Tenant', value: property.tenant?.name || 'Vacant' },
                { label: 'Files', value: `${docs.length} doc${docs.length === 1 ? '' : 's'}` },
              ]}
              actions={
                <div className="flex items-center gap-2 w-full pt-1">
                  <button
                    type="button"
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-[#DC5F12]/10 text-[#DC5F12] flex items-center justify-center gap-1.5"
                    onClick={() => openAttachFlow(property)}
                  >
                    <Upload size={14} />
                    Attach
                  </button>
                  <button
                    type="button"
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center gap-1.5"
                    onClick={() => {
                      setPropertyFilter(property.id);
                      setViewScope('all');
                      onManageDocuments?.(property);
                    }}
                  >
                    <FolderOpen size={14} />
                    Manage
                  </button>
                  <button
                    type="button"
                    className="p-2 text-xs font-semibold rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center"
                    onClick={() => onViewProperty(property)}
                    title="View property"
                  >
                    <Building2 size={14} />
                  </button>
                </div>
              }
            >
              <div className="space-y-1.5 text-xs text-slate-600 pt-1">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Status</span>
                  <span className="font-semibold text-slate-700 capitalize">{property.status.replace('-', ' ')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Total Attached Docs</span>
                  <span className="font-medium text-slate-700">{allPropDocs.length} files</span>
                </div>
              </div>
            </MobileAccordionCard>
          );
        })}
      </div>
    </>
  );

  const renderTenantCards = () => (
    <div className="ll-docs-card-grid">
      {filteredTenants.map(({ property, tenant, docs }) => (
        <article key={`${property.id}-${tenant.id}`} className="ll-docs-card">
          <div className="ll-docs-card-top">
            <div className="ll-docs-card-identity">
              <div className="ll-docs-card-thumb is-placeholder">
                <Users size={22} />
              </div>
              <div>
                <h3>{tenant.name}</h3>
                <p>{property.address}</p>
                <div className="ll-docs-card-meta">
                  <span className="ll-docs-chip">{tenant.status}</span>
                  <span className="ll-docs-rent">£{tenant.rentAmount.toLocaleString()}/mo</span>
                </div>
              </div>
            </div>
            <span className="ll-docs-status-pill is-valid">
              {docs.length} file{docs.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="ll-docs-file-list">
            <div className="ll-docs-file-list-label">Property Documents</div>
            {docs.length === 0 ? (
              <div className="ll-docs-file-row">
                <span className="ll-docs-file-row-name">
                  <FileText size={14} />
                  <span>No matching files</span>
                </span>
              </div>
            ) : (
              docs.slice(0, 4).map((doc) => (
                <button
                  key={documentRowKey(doc)}
                  type="button"
                  className="ll-docs-file-row is-clickable"
                  onClick={() => openInspectionDrawer(doc)}
                >
                  <div className="ll-docs-file-row-name">
                    {statusIcon(doc.status)}
                    <span title={doc.name}>{doc.name}</span>
                  </div>
                  <span className={`ll-docs-status-pill is-${doc.status}`}>
                    {statusLabel(doc.status)}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="ll-docs-card-footer">
            <button
              type="button"
              className="ll-docs-link-btn"
              onClick={() => openAttachFlow(property)}
            >
              <Plus size={14} />
              Attach File
            </button>
            <button
              type="button"
              className="ll-docs-link-btn is-muted"
              onClick={() => onViewProperty(property)}
            >
              <Building2 size={14} />
              View Property
            </button>
          </div>
        </article>
      ))}
    </div>
  );

  const renderTenantTable = () => (
    <>
      <div className="ll-docs-table-wrap hidden md:block">
        <div className="ll-docs-table-scroll">
          <table className="ll-docs-table">
            <thead>
              <tr>
                <th>Tenant / Applicant</th>
                <th>Assigned Property</th>
                <th>Lease Status</th>
                <th>Attached Files</th>
                <th className="is-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTenants.map(({ property, tenant, docs }) => (
                <tr key={`${property.id}-${tenant.id}`}>
                  <td style={{ fontWeight: 700, color: '#0f172a' }}>{tenant.name}</td>
                  <td>
                    <button
                      type="button"
                      className="ll-docs-prop-btn"
                      onClick={() => onViewProperty(property)}
                    >
                      <Building2 size={14} />
                      <span>{property.address}</span>
                    </button>
                  </td>
                  <td style={{ textTransform: 'capitalize' }}>{tenant.status}</td>
                  <td>{docs.length}</td>
                  <td className="is-right">
                    <div className="ll-docs-row-actions">
                      <button
                        type="button"
                        className="ll-docs-icon-btn"
                        title="Manage documents"
                        onClick={() => {
                          setPropertyFilter(property.id);
                          setViewScope('all');
                          onManageDocuments?.(property);
                        }}
                      >
                        <FolderOpen size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="md:hidden mob-accordion-container space-y-3">
        {filteredTenants.map(({ property, tenant, docs }) => (
          <MobileAccordionCard
            key={`${property.id}-${tenant.id}`}
            initials={initialsFromName(tenant.name || 'TN')}
            title={tenant.name}
            subtitle={property.address}
            statusBadge={{
              label: tenant.status,
              variant: tenant.status === 'active' ? 'success' : 'neutral',
            }}
            metrics={[
              { label: 'Files', value: `${docs.length} doc${docs.length === 1 ? '' : 's'}` },
              { label: 'Lease', value: tenant.status },
            ]}
            actions={
              <div className="flex items-center gap-2 w-full pt-1">
                <button
                  type="button"
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center gap-1.5"
                  onClick={() => {
                    setPropertyFilter(property.id);
                    setViewScope('all');
                    onManageDocuments?.(property);
                  }}
                >
                  <FolderOpen size={14} />
                  Manage Documents
                </button>
                <button
                  type="button"
                  className="py-2 px-3 text-xs font-semibold rounded-lg bg-[#DC5F12]/10 text-[#DC5F12] flex items-center justify-center gap-1"
                  onClick={() => onViewProperty(property)}
                >
                  <Building2 size={14} />
                  View Property
                </button>
              </div>
            }
          />
        ))}
      </div>
    </>
  );

  return (
    <div className="ll-docs">
      <header className="ll-docs-header">
        <div className="ll-docs-inner ll-docs-header-inner">
          <div className="ll-docs-header-copy">
            <h1>Your Documents</h1>
            <p>
              Inspect, attach, and audit compliance files
              <br />
              linked to each property and tenant.
            </p>
          </div>

          <div className="ll-docs-header-actions">
            <button
              type="button"
              className={`ll-docs-header-icon hidden lg:inline-flex${isRefreshing ? ' refreshing' : ''}`}
              title="Refresh Portfolio Data"
              onClick={handleRefresh}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="ll-docs-header-icon hidden lg:inline-flex"
              title="Settings"
              onClick={onViewSettings}
            >
              <Settings size={18} />
            </button>
            <button
              type="button"
              className="ll-docs-header-icon hidden lg:inline-flex"
              title="Notifications"
              onClick={onViewNotifications}
            >
              <Bell size={18} />
              <span className="ll-docs-header-dot" />
            </button>

            <div className="ll-docs-scope" role="tablist" aria-label="Document view scope">
              <button
                type="button"
                role="tab"
                aria-selected={viewScope === 'property'}
                className={`ll-docs-scope-btn${viewScope === 'property' ? ' is-active' : ''}`}
                onClick={() => setViewScope('property')}
              >
                <Home size={14} />
                <span className="hide-sm">By Property</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewScope === 'tenant'}
                className={`ll-docs-scope-btn${viewScope === 'tenant' ? ' is-active' : ''}`}
                onClick={() => setViewScope('tenant')}
              >
                <Users size={14} />
                <span className="hide-sm">By Tenant</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewScope === 'all'}
                className={`ll-docs-scope-btn${viewScope === 'all' ? ' is-active' : ''}`}
                onClick={() => setViewScope('all')}
              >
                <FileText size={14} />
                <span className="hide-sm">All Documents</span>
              </button>
            </div>

            <button
              type="button"
              className="ll-docs-btn-attach"
              onClick={() => openAttachFlow()}
            >
              <Upload size={16} />
              Upload Document
            </button>
          </div>
        </div>
      </header>

      <div className="ll-docs-inner ll-docs-body">
        <div className="ll-docs-kpi-grid">
          <div className="ll-docs-kpi">
            <div className="ll-docs-kpi-top">
              <span className="ll-docs-kpi-label">Total Attached Files</span>
              <span className="ll-docs-kpi-icon is-blue">
                <FileText size={16} />
              </span>
            </div>
            <div>
              <div className="ll-docs-kpi-value">{documentStats.total}</div>
              <p className="ll-docs-kpi-hint">Linked to property or tenant</p>
            </div>
          </div>

          <div className="ll-docs-kpi">
            <div className="ll-docs-kpi-top">
              <span className="ll-docs-kpi-label">Properties Documented</span>
              <span className="ll-docs-kpi-icon is-green">
                <Home size={16} />
              </span>
            </div>
            <div>
              <div className="ll-docs-kpi-value">{documentStats.propertiesDocumented}</div>
              <p className="ll-docs-kpi-hint is-green">
                {documentStats.compliancePct}% Compliance Health
              </p>
            </div>
          </div>

          <div className="ll-docs-kpi">
            <div className="ll-docs-kpi-top">
              <span className="ll-docs-kpi-label">Tenants Tracked</span>
              <span className="ll-docs-kpi-icon is-purple">
                <Users size={16} />
              </span>
            </div>
            <div>
              <div className="ll-docs-kpi-value">{documentStats.tenantsTracked}</div>
              <p className="ll-docs-kpi-hint">
                {documentStats.valid} valid · {documentStats.expired} expired
              </p>
            </div>
          </div>

          <div className="ll-docs-kpi">
            <div className="ll-docs-kpi-top">
              <span className="ll-docs-kpi-label">Action & Renewals</span>
              <span className="ll-docs-kpi-icon is-amber">
                <AlertTriangle size={16} />
              </span>
            </div>
            <div>
              <div
                className={`ll-docs-kpi-value${documentStats.actionsNeeded > 0 ? ' is-amber' : ''}`}
              >
                {documentStats.actionsNeeded}
              </div>
              <p className="ll-docs-kpi-hint is-amber">
                {documentStats.expiringSoon} expiring · {documentStats.expired} expired
              </p>
            </div>
          </div>
        </div>

        <div className="ll-docs-inner" style={{ marginTop: 16, marginBottom: 8 }}>
          <AccountVerificationPanel />
        </div>

        {documentStats.expired > 0 && (
          <div className="ll-docs-alert is-danger" role="status">
            <AlertTriangle size={16} />
            <div>
              <strong>{documentStats.expired} documents have expired</strong> and require immediate
              attention.
            </div>
          </div>
        )}

        {documentStats.expiringSoon > 0 && (
          <div
            className="ll-docs-alert is-warn cursor-pointer hover:bg-amber-100/70 transition-colors"
            role="button"
            tabIndex={0}
            onClick={() => {
              setTypeFilter('all');
              setStatusFilter('expiring-soon');
              setPropertyFilter('all');
              setTenantFilter('all');
              setSearchTerm('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                setTypeFilter('all');
                setStatusFilter('expiring-soon');
                setPropertyFilter('all');
                setTenantFilter('all');
                setSearchTerm('');
              }
            }}
          >
            <Clock size={16} className="shrink-0 text-amber-700" />
            <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>{documentStats.expiringSoon} document{documentStats.expiringSoon > 1 ? 's are' : ' is'} expiring soon</strong> and should be renewed.
              </div>
              <span className="text-xs font-bold text-amber-900 underline hover:text-amber-950">
                View expiring documents →
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          className="ll-docs-dropzone"
          onClick={() => openAttachFlow()}
          disabled={false}
        >
          <div className="ll-docs-dropzone-main">
            <span className="ll-docs-dropzone-icon">
              <Upload size={22} />
            </span>
            <div>
              <h3>Upload Document</h3>
              <p>
                Upload compliance certificates or documents. Property is optional - leave blank to save to your vault.
              </p>
            </div>
          </div>
          <span className="ll-docs-dropzone-btn">Browse & Attach</span>
        </button>

        <div className="ll-docs-toolbar">
          <div className="ll-docs-toolbar-top">
            <div className="ll-docs-cats" role="tablist" aria-label="Document categories">
              {(
                [
                  ['all', 'All Files'],
                  ['compliance', 'Compliance'],
                  ['contracts', 'Contracts'],
                  ['insurance', 'Insurance'],
                  ['other', 'Other'],
                  ['unassigned', 'Unassigned'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`ll-docs-cat${typeFilter === key ? ' is-active' : ''}`}
                  onClick={() => setTypeFilter(key)}
                >
                  {label} ({categoryCounts[key]})
                </button>
              ))}
            </div>

            <div className="ll-docs-display" role="group" aria-label="Display style">
              <button
                type="button"
                className={`ll-docs-display-btn${displayStyle === 'grid' ? ' is-active' : ''}`}
                onClick={() => setDisplayStyle('grid')}
              >
                <LayoutGrid size={14} />
                <span className="hide-sm">Grid View</span>
              </button>
              <button
                type="button"
                className={`ll-docs-display-btn${displayStyle === 'table' ? ' is-active' : ''}`}
                onClick={() => setDisplayStyle('table')}
              >
                <List size={14} />
                <span className="hide-sm">Table View</span>
              </button>
            </div>
          </div>

          <div className="ll-docs-toolbar-filters">
            <div className="ll-docs-search">
              <Search size={16} />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search document, property, or tenant..."
                aria-label="Search documents"
              />
            </div>

            {isMobile ? (
              <button
                type="button"
                className={`ll-docs-filter-btn${activeFilterCount > 0 ? ' is-active' : ''}`}
                onClick={openFilterSheet}
                aria-haspopup="dialog"
              >
                <SlidersHorizontal size={15} />
                Filters
                {activeFilterCount > 0 ? <span className="ll-docs-filter-count">{activeFilterCount}</span> : null}
              </button>
            ) : (
              renderFilterSelects(
                { property: propertyFilter, tenant: tenantFilter, status: statusFilter },
                (key, value) => {
                  if (key === 'property') setPropertyFilter(value);
                  else if (key === 'tenant') setTenantFilter(value);
                  else applyStatusFilter(value);
                },
              )
            )}
          </div>
        </div>

        {isMobile && (
          <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
            <SheetContent
              side="bottom"
              className="ll-docs-filter-sheet z-[960] rounded-t-2xl p-0 gap-0"
              overlayClassName="z-[950]"
            >
              <SheetHeader className="ll-docs-filter-sheet-head">
                <SheetTitle>Filter documents</SheetTitle>
                <SheetDescription>Narrow by property, tenant, or audit status.</SheetDescription>
              </SheetHeader>
              <div className="ll-docs-filter-sheet-body">
                {renderFilterSelects(draftFilters, (key, value) =>
                  setDraftFilters((prev) => ({ ...prev, [key]: value })),
                )}
              </div>
              <div className="ll-docs-filter-sheet-foot">
                <button
                  type="button"
                  className="ll-docs-filter-sheet-btn is-secondary"
                  onClick={() => setDraftFilters({ property: 'all', tenant: 'all', status: 'all' })}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="ll-docs-filter-sheet-btn is-primary"
                  onClick={applyDraftFilters}
                >
                  Apply
                </button>
              </div>
            </SheetContent>
          </Sheet>
        )}

        {vaultEmpty ? (
          <div className="ll-docs-empty">
            <div className="ll-docs-empty-icon">
              <FolderOpen size={28} />
            </div>
            <h3>No Documents in Vault Yet</h3>
            <p>
              Upload compliance certificates, tenancy agreements, and documents to your vault anytime. You can link them to properties now or later.
            </p>
            <div className="ll-docs-empty-actions">
              <button
                type="button"
                className="ll-docs-btn-attach"
                onClick={() => openAttachFlow()}
              >
                <Upload size={16} />
                Upload Document
              </button>
            </div>
          </div>
        ) : filterEmpty ? (
          <div className="ll-docs-empty is-filter">
            <div className="ll-docs-empty-icon">
              <Search size={22} />
            </div>
            <h3>No matching documents found</h3>
            {statusFilter === 'expiring-soon' && documentStats.expiringSoon > 0 ? (
              <p>
                No expiring documents found in the current category/filter selection. You have {documentStats.expiringSoon} expiring document{documentStats.expiringSoon > 1 ? 's' : ''} in your portfolio.
              </p>
            ) : (
              <p>
                No documents match your active property, tenant, or category filters. Try clearing your
                filters or attach a new file.
              </p>
            )}
            <div className="ll-docs-empty-actions">
              {statusFilter === 'expiring-soon' && documentStats.expiringSoon > 0 && typeFilter !== 'all' && (
                <button
                  type="button"
                  className="ll-docs-ghost-btn font-semibold text-[#136C9E] border-[#136C9E]"
                  onClick={() => {
                    setTypeFilter('all');
                    setPropertyFilter('all');
                    setTenantFilter('all');
                    setSearchTerm('');
                  }}
                >
                  View All Expiring Documents ({documentStats.expiringSoon})
                </button>
              )}
              <button type="button" className="ll-docs-ghost-btn" onClick={resetFilters}>
                Reset Filters
              </button>
            </div>
          </div>
        ) : (
          <>
            {viewScope === 'property' && (
              <section className="space-y-4">
                {typeFilter === 'unassigned' ? (
                  <>
                    <div className="ll-docs-section-head">
                      <h2>Unassigned Documents Vault</h2>
                      <span>
                        Showing {filteredDocuments.length} document{filteredDocuments.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {renderBulkBar()}
                    {effectiveDisplay === 'table'
                      ? renderDocumentTable(filteredDocuments)
                      : renderDocumentGrid(filteredDocuments)}
                  </>
                ) : (
                  <>
                    {filteredProperties.length > 0 && (
                      <>
                        <div className="ll-docs-section-head">
                          <h2>Properties & Attached Document Packs</h2>
                          <span>
                            Showing {filteredProperties.length} propert
                            {filteredProperties.length === 1 ? 'y' : 'ies'}
                          </span>
                        </div>
                        {effectiveDisplay === 'grid' ? renderPropertyCards() : renderPropertyTable()}
                      </>
                    )}

                    {hasMatchingUnassigned && (
                      <div style={{ marginTop: 32 }}>
                        <div className="ll-docs-section-head">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Link2 size={16} style={{ color: 'var(--amber-11, #d97706)' }} />
                            <h2>Unassigned Documents in Vault</h2>
                          </div>
                          <span>
                            {filteredDocuments.filter((d) => d.isUnassigned || !d.propertyId).length} document{filteredDocuments.filter((d) => d.isUnassigned || !d.propertyId).length === 1 ? '' : 's'} not linked to a property
                          </span>
                        </div>
                        {renderBulkBar()}
                        {effectiveDisplay === 'table'
                          ? renderDocumentTable(filteredDocuments.filter((d) => d.isUnassigned || !d.propertyId))
                          : renderDocumentGrid(filteredDocuments.filter((d) => d.isUnassigned || !d.propertyId))}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
            {viewScope === 'tenant' && (
              <section className="space-y-4">
                {typeFilter === 'unassigned' ? (
                  <>
                    <div className="ll-docs-section-head">
                      <h2>Unassigned Documents Vault</h2>
                      <span>
                        Showing {filteredDocuments.length} document{filteredDocuments.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {renderBulkBar()}
                    {effectiveDisplay === 'table'
                      ? renderDocumentTable(filteredDocuments)
                      : renderDocumentGrid(filteredDocuments)}
                  </>
                ) : (
                  <>
                    <div className="ll-docs-section-head">
                      <h2>Tenants & Attached Document Records</h2>
                      <span>
                        Showing {filteredTenants.length} tenant
                        {filteredTenants.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {filteredTenants.length === 0 ? (
                      <div className="ll-docs-empty is-filter">
                        <div className="ll-docs-empty-icon">
                          <Users size={22} />
                        </div>
                        <h3>No tenants with documents</h3>
                        <p>
                          Assign tenants to properties to group documents by tenant, or switch to By
                          Property / All Documents.
                        </p>
                      </div>
                    ) : effectiveDisplay === 'grid' ? (
                      renderTenantCards()
                    ) : (
                      renderTenantTable()
                    )}
                  </>
                )}
              </section>
            )}

            {viewScope === 'all' && (
              <section className="space-y-4">
                <div className="ll-docs-section-head">
                  <h2>{typeFilter === 'unassigned' ? 'Unassigned Documents Vault' : 'All Document Records'}</h2>
                  <span>
                    Showing {filteredDocuments.length} file
                    {filteredDocuments.length === 1 ? '' : 's'}
                  </span>
                </div>
                {renderBulkBar()}
                {effectiveDisplay === 'table'
                  ? renderDocumentTable()
                  : renderDocumentGrid()}
              </section>
            )}
          </>
        )}
      </div>

      {attachModalOpen && (
        <div
          className="ll-docs-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ll-docs-attach-title"
          onClick={closeAttachModal}
        >
          <div className="ll-docs-attach-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ll-docs-attach-head">
              <div>
                <h3 id="ll-docs-attach-title">
                  {attachStep === 1 ? 'Upload Document - Details' : 'Upload Document - Select File'}
                </h3>
                <p>
                  {attachStep === 1
                    ? 'Enter document details and select property assignment.'
                    : `Upload file for ${
                        attachForm.propertyId
                          ? (properties || []).find((p) => p.id === attachForm.propertyId)?.address || 'Selected Property'
                          : "Vault (Don't assign to a property yet)"
                      }`}
                </p>
              </div>
              <button
                type="button"
                className="ll-docs-icon-btn"
                aria-label="Close"
                onClick={closeAttachModal}
              >
                <X size={16} />
              </button>
            </div>

            {uploadError && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#fee2e2',
                  color: '#b91c1c',
                  fontSize: 13,
                  marginBottom: 14,
                }}
              >
                {uploadError}
              </div>
            )}

            {attachStep === 1 ? (
              <form
                className="ll-docs-attach-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  setAttachStep(2);
                }}
              >
                <label className="ll-docs-field">
                  <span>Document Title</span>
                  <input
                    type="text"
                    placeholder="e.g. Gas Safety Certificate 2026 (or auto-named from file)"
                    value={attachForm.title}
                    onChange={(e) => setAttachForm((prev) => ({ ...prev, title: e.target.value }))}
                  />
                </label>

                <label className="ll-docs-field">
                  <span>Target Property</span>
                  <select
                    value={attachForm.propertyId}
                    onChange={(e) => {
                      const nextProperty = activeProperties.find((p) => p.id === e.target.value);
                      setAttachForm((prev) => ({
                        ...prev,
                        propertyId: e.target.value,
                        tenant: nextProperty?.tenant?.name || 'Property-Wide',
                      }));
                    }}
                  >
                    <option value="">Don't assign to a property yet (Save to Vault)</option>
                    {activeProperties.map((property) => (
                      <option key={property.id} value={property.id}>
                        {property.address}
                      </option>
                    ))}
                  </select>
                  {(!activeProperties || activeProperties.length === 0) && (
                    <p style={{ fontSize: 12, color: '#64748b', margin: '4px 0 0' }}>
                      No properties added yet. This document will be saved to your vault so you can assign it later.
                    </p>
                  )}
                </label>

                {attachForm.propertyId && (
                  <label className="ll-docs-field">
                    <span>Target Tenant (Optional)</span>
                    <select
                      value={attachForm.tenant}
                      onChange={(e) => setAttachForm((prev) => ({ ...prev, tenant: e.target.value }))}
                    >
                      <option value="Property-Wide">Property-Wide (Building Compliance)</option>
                      {tenantOptions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="ll-docs-field">
                  <span>Document Category</span>
                  <select
                    required
                    value={attachForm.category}
                    onChange={(e) =>
                      setAttachForm((prev) => ({
                        ...prev,
                        category: e.target.value as AttachCategory,
                      }))
                    }
                  >
                    {ATTACH_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="ll-docs-attach-grid">
                  <label className="ll-docs-field">
                    <span>Issue Date</span>
                    <DateInput
                      value={attachForm.issueDate}
                      onChange={(e) =>
                        setAttachForm((prev) => ({ ...prev, issueDate: e.target.value }))
                      }
                    />
                  </label>
                  <label className="ll-docs-field">
                    <span>Expiry Date (Optional)</span>
                    <DateInput
                      value={attachForm.expiryDate}
                      onChange={(e) =>
                        setAttachForm((prev) => ({ ...prev, expiryDate: e.target.value }))
                      }
                    />
                  </label>
                </div>

                <div className="ll-docs-attach-actions">
                  <button type="button" className="ll-docs-ghost-btn" onClick={closeAttachModal}>
                    Cancel
                  </button>
                  <button type="submit" className="ll-docs-btn-attach">
                    Continue to File Upload →
                  </button>
                </div>
              </form>
            ) : (
              <div className="ll-docs-attach-form">
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600 }}>Destination: </span>
                    {attachForm.propertyId
                      ? (properties || []).find((p) => p.id === attachForm.propertyId)?.address || 'Selected Property'
                      : "Vault (Don't assign to a property yet)"}
                  </div>
                  <button
                    type="button"
                    className="ll-docs-ghost-btn"
                    style={{ fontSize: 11, padding: '2px 8px', height: 'auto' }}
                    onClick={() => setAttachStep(1)}
                  >
                    Edit
                  </button>
                </div>

                <div
                  className={`ll-docs-attach-drop ${isDragOver ? 'is-drag-over' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      handleFileSelect(e.dataTransfer.files[0]);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    cursor: 'pointer',
                    padding: '28px 16px',
                    border: isDragOver
                      ? '2px dashed var(--primary-color, #2563eb)'
                      : '2px dashed #cbd5e1',
                    background: isDragOver ? 'rgba(37, 99, 235, 0.05)' : '#f8fafc',
                    borderRadius: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    transition: 'all 0.15s ease',
                  }}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    style={{ display: 'none' }}
                    accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFileSelect(e.target.files[0]);
                      }
                    }}
                  />
                  <Upload size={32} style={{ color: 'var(--primary-color, #2563eb)', marginBottom: 4 }} />
                  <strong style={{ fontSize: 13, color: '#1e293b' }}>
                    Drag &amp; drop your document here, or click to browse
                  </strong>
                  <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                    PDF, JPG, PNG, DOCX up to 25MB
                  </p>
                </div>

                {selectedFile && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      background: '#f1f5f9',
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <FileText size={22} style={{ color: 'var(--primary-color, #2563eb)', flexShrink: 0 }} />
                      <div style={{ minWidth: 0, overflow: 'hidden' }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: '#1e293b',
                            textOverflow: 'ellipsis',
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {selectedFile.name}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ll-docs-icon-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                      }}
                      title="Remove file"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}

                <div className="ll-docs-attach-actions">
                  <button
                    type="button"
                    className="ll-docs-ghost-btn"
                    onClick={() => setAttachStep(1)}
                    disabled={isUploadingFile}
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    className="ll-docs-btn-attach"
                    disabled={!selectedFile || isUploadingFile}
                    onClick={() => handlePerformUpload()}
                  >
                    {isUploadingFile ? 'Uploading to Vault...' : 'Upload Document'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {inspectionDoc && (
        <div
          className="ll-docs-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ll-docs-drawer-title"
          onClick={closeInspectionDrawer}
        >
          <aside className="ll-docs-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ll-docs-drawer-head">
              <div className="ll-docs-drawer-title-wrap">
                <div className={`ll-docs-drawer-icon is-${inspectionDoc.status}`}>
                  <FileText size={18} />
                </div>
                <div className="ll-docs-drawer-title">
                  <h2 id="ll-docs-drawer-title">{inspectionDoc.name}</h2>
                  <p>
                    {formatDocumentType(inspectionDoc.type)} · Uploaded{' '}
                    {formatDate(inspectionDoc.issueDate)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ll-docs-icon-btn"
                aria-label="Close inspection"
                onClick={closeInspectionDrawer}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ll-docs-drawer-body">
              <div className={`ll-docs-drawer-banner is-${inspectionDoc.status}`}>
                <span>{statusBannerCopy(inspectionDoc.status)}</span>
                <span>
                  {inspectionDoc.expiryDate
                    ? `Expiry: ${formatDate(inspectionDoc.expiryDate)}`
                    : 'Permanent Record'}
                </span>
              </div>

              {inspectionDoc.isUnassigned || !inspectionDoc.propertyId ? (
                <div
                  className="ll-docs-drawer-card"
                  style={{
                    border: '1px solid var(--amber-7, #fcd34d)',
                    background: 'var(--amber-2, #fffbeb)',
                  }}
                >
                  <div className="ll-docs-drawer-card-label" style={{ color: 'var(--amber-11, #b45309)' }}>
                    Vault Status
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      marginTop: 4,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Link2 size={16} style={{ color: 'var(--amber-11, #b45309)' }} />
                      <span style={{ fontSize: 13, fontWeight: 500, color: '#1e293b' }}>
                        Document stored in vault (not linked to property)
                      </span>
                    </div>
                    {onAssignDocument && (
                      <button
                        type="button"
                        className="ll-docs-btn-attach"
                        style={{ padding: '6px 12px', fontSize: 12, height: 'auto' }}
                        onClick={() => openAssignModal(inspectionDoc)}
                      >
                        <Link2 size={13} />
                        Assign to Property
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="ll-docs-drawer-card">
                    <div className="ll-docs-drawer-card-label">Attached Property</div>
                    <div className="ll-docs-drawer-card-row">
                      {(() => {
                        const property = getPropertyByDocument(inspectionDoc.propertyId);
                        const thumb = property ? coverUrl(property) : null;
                        return thumb ? (
                          <img src={thumb} alt="" className="ll-docs-drawer-thumb" />
                        ) : (
                          <div className="ll-docs-drawer-thumb is-placeholder">
                            <Building2 size={16} />
                          </div>
                        );
                      })()}
                      <div>
                        <strong>{propertyName(inspectionDoc.propertyAddress)}</strong>
                        <span>{inspectionDoc.propertyAddress}</span>
                      </div>
                    </div>
                  </div>

                  <div className="ll-docs-drawer-card">
                    <div className="ll-docs-drawer-card-label">Attached Tenant / Applicant</div>
                    <div className="ll-docs-drawer-card-row">
                      <div className="ll-docs-drawer-avatar">
                        {initialsFromName(inspectionDoc.tenantName || 'PW')}
                      </div>
                      <div>
                        <strong>{inspectionDoc.tenantName || 'Property-Wide'}</strong>
                        <span>
                          {inspectionDoc.tenantName
                            ? 'Attached to tenancy'
                            : 'Building compliance record'}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="ll-docs-drawer-section">
                <div className="ll-docs-drawer-card-label">Automated Audit & OCR Metrics</div>
                <div className="ll-docs-drawer-metrics">
                  <div>
                    <span>Document Type / Pillar</span>
                    <strong>{formatDocumentType(inspectionDoc.type)}</strong>
                  </div>
                  <div>
                    <span>OCR Hash Code</span>
                    <strong className="is-mono">{ocrCodeForDocument(inspectionDoc)}</strong>
                  </div>
                  <div>
                    <span>Compliance Notes</span>
                    <strong>
                      {inspectionDoc.status === 'valid'
                        ? 'Passes compliance verification'
                        : inspectionDoc.status === 'expiring-soon'
                          ? 'Renewal window approaching'
                          : 'Requires remediation'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="ll-docs-drawer-section">
                <div className="ll-docs-drawer-card-label">Chain of Custody Audit Trail</div>
                <div className="ll-docs-drawer-trail">
                  <div className="ll-docs-drawer-trail-item">
                    <span className="dot is-green" />
                    <div>
                      <strong>{statusBannerCopy(inspectionDoc.status)}</strong>
                      <span>
                        {userProfile?.name || 'Agent'} · {formatDate(inspectionDoc.issueDate)}
                      </span>
                    </div>
                  </div>
                  <div className="ll-docs-drawer-trail-item">
                    <span className="dot is-blue" />
                    <div>
                      <strong>OCR Extraction Completed</strong>
                      <span>Proptii AI Engine · {formatDate(inspectionDoc.issueDate)}</span>
                    </div>
                  </div>
                  <div className="ll-docs-drawer-trail-item">
                    <span className="dot" />
                    <div>
                      <strong>File Uploaded & Linked</strong>
                      <span>
                        {inspectionDoc.tenantName || 'Agent'} · {formatDate(inspectionDoc.issueDate)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {shareFeedback && <p className="ll-docs-drawer-feedback">{shareFeedback}</p>}
            </div>

            <div className="ll-docs-drawer-footer">
              <button
                type="button"
                className="ll-docs-drawer-download"
                disabled={
                  !inspectionDoc.url?.trim() ||
                  downloadingKey === documentRowKey(inspectionDoc)
                }
                onClick={() => handleDownloadDocument(inspectionDoc)}
              >
                <Download size={15} />
                Download
              </button>
              {(inspectionDoc.isUnassigned || !inspectionDoc.propertyId) && onAssignDocument && (
                <button
                  type="button"
                  className="ll-docs-drawer-share"
                  onClick={() => openAssignModal(inspectionDoc)}
                >
                  <Link2 size={15} />
                  Assign
                </button>
              )}
              {onDeleteDocuments && (
                <button
                  type="button"
                  className="ll-docs-drawer-share"
                  style={{ color: '#ef4444' }}
                  onClick={() => {
                    setDocumentToDelete({ id: inspectionDoc.id, name: inspectionDoc.name, isDrawer: true });
                  }}
                >
                  <Trash2 size={15} />
                  Delete
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {assignModalDoc && (
        <div
          className="ll-docs-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={closeAssignModal}
        >
          <div
            className="ll-docs-attach-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 440 }}
          >
            <div className="ll-docs-attach-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    background: 'var(--amber-3, #fef3c7)',
                    color: 'var(--amber-11, #d97706)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Link2 size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                    Assign to Property
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--slate-10, #64748b)', margin: 0 }}>
                    Link &quot;{assignModalDoc.name}&quot; to a property portfolio
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ll-docs-icon-btn"
                onClick={closeAssignModal}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmAssign} style={{ padding: '16px 20px 20px' }}>
              <div style={{ marginBottom: 16 }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--slate-11, #334155)',
                    marginBottom: 6,
                  }}
                >
                  Select Target Property
                </label>
                {(activeProperties && activeProperties.length > 0) ? (
                  <select
                    className="ll-docs-select"
                    style={{ width: '100%', height: 40 }}
                    value={assignTargetPropertyId}
                    onChange={(e) => setAssignTargetPropertyId(e.target.value)}
                    required
                  >
                    <option value="" disabled>Choose property...</option>
                    {activeProperties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.address}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div style={{ padding: '12px 14px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 13, color: '#64748b' }}>
                    <p style={{ margin: '0 0 8px' }}>You haven&apos;t added any properties yet. Add a property to assign this document to it.</p>
                    {onAddProperty && (
                      <button
                        type="button"
                        className="ll-docs-btn-attach"
                        style={{ fontSize: 12, padding: '4px 10px', height: 'auto' }}
                        onClick={() => {
                          closeAssignModal();
                          onAddProperty();
                        }}
                      >
                        + Add Property
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginTop: 24,
                }}
              >
                <button
                  type="button"
                  className="ll-docs-ghost-btn"
                  onClick={closeAssignModal}
                  disabled={isAssigning}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ll-docs-btn-attach"
                  disabled={isAssigning || !assignTargetPropertyId || activeProperties.length === 0}
                >
                  {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AlertDialog open={!!documentToDelete} onOpenChange={(open) => !open && setDocumentToDelete(null)}>
        <AlertDialogContent className="z-[100]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Document</AlertDialogTitle>
            <AlertDialogDescription>
              Delete "{documentToDelete?.name}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#DC5F12] hover:bg-[#c45310] focus:ring-[#DC5F12] text-white"
              onClick={() => {
                if (documentToDelete && onDeleteDocuments) {
                  onDeleteDocuments([documentToDelete.id]);
                  if (documentToDelete.isDrawer) {
                    closeInspectionDrawer();
                  }
                  setDocumentToDelete(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
