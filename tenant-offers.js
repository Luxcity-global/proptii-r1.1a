import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/components/dashboard/sections/TenantOffersPage.tsx");import __vite__cjsImport0_react_jsxDevRuntime from "/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=2aabfd96"; const jsxDEV = __vite__cjsImport0_react_jsxDevRuntime["jsxDEV"];
import * as RefreshRuntime from "/@react-refresh";
const inWebWorker = typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope;
let prevRefreshReg;
let prevRefreshSig;
if (import.meta.hot && !inWebWorker) {
  if (!window.$RefreshReg$) {
    throw new Error(
      "@vitejs/plugin-react can't detect preamble. Something is wrong."
    );
  }
  prevRefreshReg = window.$RefreshReg$;
  prevRefreshSig = window.$RefreshSig$;
  window.$RefreshReg$ = RefreshRuntime.getRefreshReg("C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx");
  window.$RefreshSig$ = RefreshRuntime.createSignatureFunctionForTransform;
}
var _s = $RefreshSig$();
import __vite__cjsImport3_react from "/node_modules/.vite/deps/react.js?v=2aabfd96"; const useMemo = __vite__cjsImport3_react["useMemo"]; const useState = __vite__cjsImport3_react["useState"];
import { useAuth } from "/src/contexts/AuthContext.tsx";
import { LETTING_OFFER_STAGES, SALE_OFFER_STAGES, OfferBoard } from "/src/components/offers/OfferBoard.tsx?t=1797001182977";
import { ApplicantOfferModal, ApplicantOfferUpdates } from "/src/components/offers/roleHandoffs.tsx?t=1797001175378";
import { OfferThreadDialog, offerHasUnread } from "/src/components/offers/OfferThreadDialog.tsx";
import { useAgentPrototypeStore } from "/src/services/agentPrototypeStore.ts?t=1797001175378";
const TenantOffersPage = () => {
  _s();
  const { user } = useAuth();
  const { state, movePipelineDealStage, shareTenantPassport } = useAgentPrototypeStore();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [layout, setLayout] = useState("grid");
  const [note, setNote] = useState(null);
  const [composing, setComposing] = useState(false);
  const [messageTarget, setMessageTarget] = useState(null);
  const email = user?.email?.toLowerCase() || "";
  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sales = state.saleOffers.filter((offer) => {
      const buyer = state.buyers.find((item) => item.id === offer.buyerId);
      return buyer?.email?.toLowerCase() === email;
    }).map((offer) => {
      const property = state.properties.find((item) => item.id === offer.propertyId);
      const summaryIssued = Boolean(offer.saleAgreedIssuedAt);
      const stageIndex = summaryIssued || offer.sellerDecision === "accepted" ? 3 : offer.sellerDecision === "waiting_seller" || offer.sellerDecision === "declined" ? 2 : 0;
      const personDetail = summaryIssued ? "Sale agreed" : offer.sellerDecision === "accepted" ? "Landlord accepted. Your agent is issuing the summary." : offer.sellerDecision === "declined" ? offer.counterAmount ? `Landlord asked for £${offer.counterAmount.toLocaleString()}` : "Landlord asked for more" : offer.sellerDecision === "waiting_seller" ? "With the landlord" : "Waiting on your agent";
      return {
        id: offer.id,
        track: "sales",
        address: property?.address || "Property",
        image: property?.coverImage,
        priceLabel: "Your offer",
        price: `£${offer.offerAmount.toLocaleString()}`,
        personName: state.agencyProfile.name,
        personDetail,
        stages: SALE_OFFER_STAGES,
        stageIndex,
        completed: summaryIssued,
        onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: "sale", propertyAddress: property?.address || "Property" }),
        messageUnread: offerHasUnread(state.offerThreads, offer.id, "applicant")
      };
    });
    const rentals = state.rentalOffers.filter((offer) => offer.applicantEmail.toLowerCase() === email).map((offer) => {
      const property = state.properties.find((item) => item.id === offer.propertyId);
      const invite = state.passportInvites.find(
        (item) => item.propertyId === offer.propertyId && item.tenantEmail.toLowerCase() === email
      );
      const actions = [];
      if (invite && invite.status !== "shared" && offer.landlordDecision === "not_sent") {
        actions.push({
          label: "Share passport",
          onClick: () => {
            shareTenantPassport({
              applicantName: user?.name || offer.applicantName,
              applicantEmail: email,
              propertyId: offer.propertyId
            });
            setNote("Passport shared. Your agent can send the rent to the landlord.");
          }
        });
      }
      const stageIndex = offer.landlordDecision === "accepted" ? 3 : offer.landlordDecision === "waiting_landlord" || offer.landlordDecision === "countered" ? 2 : invite?.status === "shared" ? 1 : 0;
      const personDetail = offer.landlordDecision === "accepted" ? "Landlord accepted this rent" : offer.landlordDecision === "countered" ? `Landlord asked for £${(offer.counterAmount || offer.offerAmount).toLocaleString()} a month` : offer.landlordDecision === "waiting_landlord" ? "With the landlord" : invite?.status === "shared" ? "Passport shared. Waiting on your agent." : "Waiting on your agent";
      return {
        id: offer.id,
        track: "lettings",
        address: property?.address || "Property",
        image: property?.coverImage,
        priceLabel: "Your rent offer",
        price: `£${offer.offerAmount.toLocaleString()}/mo`,
        personName: state.agencyProfile.name,
        personDetail,
        stages: LETTING_OFFER_STAGES,
        stageIndex,
        completed: offer.landlordDecision === "accepted",
        actions,
        onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: "rent", propertyAddress: property?.address || "Property" }),
        messageUnread: offerHasUnread(state.offerThreads, offer.id, "applicant")
      };
    });
    const covered = new Set(state.rentalOffers.filter((offer) => offer.applicantEmail.toLowerCase() === email).map((offer) => offer.pipelineDealId));
    const ids = ["application_received", "passport_verification", "agreement_safety_gate", "move_in_ready"];
    const other = state.pipelineDeals.filter((deal) => deal.track === "lettings" && ids.includes(deal.stage) && deal.clientEmail?.toLowerCase() === email && !covered.has(deal.id)).map((deal) => {
      const property = state.properties.find((item) => item.id === deal.propertyId);
      const actions = [];
      if (deal.stage === "passport_verification") {
        actions.push({
          label: "Share passport",
          onClick: () => {
            shareTenantPassport({
              applicantName: user?.name || deal.clientName,
              applicantEmail: email,
              propertyId: deal.propertyId
            });
            movePipelineDealStage(deal.id, "next");
            setNote("Passport shared. Your agent can continue the agreement.");
          }
        });
      }
      if (deal.stage === "agreement_safety_gate") {
        actions.push({
          label: "Confirm agreement",
          onClick: () => {
            movePipelineDealStage(deal.id, "next");
            setNote("Agreement confirmed. Move-in is ready.");
          }
        });
      }
      return {
        id: deal.id,
        track: "lettings",
        address: property?.address || "Property",
        image: property?.coverImage,
        priceLabel: "Agreed rent",
        price: `£${deal.headlineValue.toLocaleString()}/mo`,
        personName: deal.clientName,
        personDetail: deal.stage === "move_in_ready" ? "Move-in ready" : "Your application",
        stages: LETTING_OFFER_STAGES,
        stageIndex: Math.max(0, ids.indexOf(deal.stage)),
        completed: deal.stage === "move_in_ready",
        actions,
        onMessage: () => setMessageTarget({ offerId: deal.id, offerKind: "rent", propertyAddress: property?.address || "Property" }),
        messageUnread: offerHasUnread(state.offerThreads, deal.id, "applicant")
      };
    });
    return [...sales, ...rentals, ...other].filter((item) => {
      if (filter === "progress" && item.completed) return false;
      if (filter === "completed" && !item.completed) return false;
      if (!q) return true;
      return item.address.toLowerCase().includes(q) || item.personName.toLowerCase().includes(q);
    });
  }, [state, filter, search, email, user?.name, shareTenantPassport, movePipelineDealStage]);
  return /* @__PURE__ */ jsxDEV("div", { className: "max-w-[1120px] mx-auto px-4 sm:px-6 py-6 space-y-4 font-nunito-sans", children: [
    /* @__PURE__ */ jsxDEV("div", { className: "flex flex-wrap items-start justify-between gap-3", children: [
      /* @__PURE__ */ jsxDEV("div", { children: [
        /* @__PURE__ */ jsxDEV("h1", { className: "font-archivo text-[28px] font-bold text-slate-900 tracking-tight", children: "Offers & applications" }, void 0, false, {
          fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
          lineNumber: 186,
          columnNumber: 11
        }, this),
        /* @__PURE__ */ jsxDEV("p", { className: "font-nunito-sans text-sm text-slate-500 mt-1", children: "An offer starts here, goes to your agent, then to the landlord. You will see each decision on this page." }, void 0, false, {
          fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
          lineNumber: 187,
          columnNumber: 11
        }, this)
      ] }, void 0, true, {
        fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
        lineNumber: 185,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("button", { type: "button", onClick: () => setComposing(true), className: "min-h-[44px] px-5 rounded-full bg-[#DC5F12] text-white font-archivo text-sm font-semibold", children: "Make an offer" }, void 0, false, {
        fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
        lineNumber: 189,
        columnNumber: 9
      }, this)
    ] }, void 0, true, {
      fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
      lineNumber: 184,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV(ApplicantOfferUpdates, {}, void 0, false, {
      fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
      lineNumber: 193,
      columnNumber: 7
    }, this),
    note && /* @__PURE__ */ jsxDEV("p", { className: "rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900", children: note }, void 0, false, {
      fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
      lineNumber: 194,
      columnNumber: 16
    }, this),
    /* @__PURE__ */ jsxDEV(OfferBoard, { items, filter, onFilter: setFilter, search, onSearch: setSearch, layout, onLayout: setLayout }, void 0, false, {
      fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
      lineNumber: 195,
      columnNumber: 7
    }, this),
    messageTarget && /* @__PURE__ */ jsxDEV(
      OfferThreadDialog,
      {
        viewer: "applicant",
        senderName: user?.name || "Applicant",
        offerId: messageTarget.offerId,
        offerKind: messageTarget.offerKind,
        propertyAddress: messageTarget.propertyAddress,
        onClose: () => setMessageTarget(null)
      },
      void 0,
      false,
      {
        fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
        lineNumber: 197,
        columnNumber: 7
      },
      this
    ),
    /* @__PURE__ */ jsxDEV(ApplicantOfferModal, { open: composing, onClose: () => setComposing(false) }, void 0, false, {
      fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
      lineNumber: 206,
      columnNumber: 7
    }, this)
  ] }, void 0, true, {
    fileName: "C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx",
    lineNumber: 183,
    columnNumber: 5
  }, this);
};
_s(TenantOffersPage, "4vu6Okmx8XfNXjCntr+ca+TJiL8=", false, function() {
  return [useAuth, useAgentPrototypeStore];
});
_c = TenantOffersPage;
export default TenantOffersPage;
var _c;
$RefreshReg$(_c, "TenantOffersPage");
if (import.meta.hot && !inWebWorker) {
  window.$RefreshReg$ = prevRefreshReg;
  window.$RefreshSig$ = prevRefreshSig;
}
if (import.meta.hot && !inWebWorker) {
  RefreshRuntime.__hmr_import(import.meta.url).then((currentExports) => {
    RefreshRuntime.registerExportsForReactRefresh("C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx", currentExports);
    import.meta.hot.accept((nextExports) => {
      if (!nextExports) return;
      const invalidateMessage = RefreshRuntime.validateRefreshBoundaryAndEnqueueUpdate("C:/Users/ESMIS 2601/Documents/GitHub/proptii-r1.1a/src/components/dashboard/sections/TenantOffersPage.tsx", currentExports, nextExports);
      if (invalidateMessage) import.meta.hot.invalidate(invalidateMessage);
    });
  });
}

//# sourceMappingURL=data:application/json;base64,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LE9BQUUsV0FBVSx5RkFBeUZBLGtCQUF0RztBQUFBO0FBQUE7QUFBQTtBQUFBLFdBQTJHO0FBQUEsSUFDcEgsdUJBQUMsY0FBVyxPQUFjLFFBQWdCLFVBQVVMLFdBQVcsUUFBZ0IsVUFBVUUsV0FBVyxRQUFnQixVQUFVRSxhQUE5SDtBQUFBO0FBQUE7QUFBQTtBQUFBLFdBQXdJO0FBQUEsSUFDdklLLGlCQUNDO0FBQUEsTUFBQztBQUFBO0FBQUEsUUFDQyxRQUFPO0FBQUEsUUFDUCxZQUFZZCxNQUFNbUQsUUFBUTtBQUFBLFFBQzFCLFNBQVNyQyxjQUFjeUM7QUFBQUEsUUFDdkIsV0FBV3pDLGNBQWMwQztBQUFBQSxRQUN6QixpQkFBaUIxQyxjQUFjMkM7QUFBQUEsUUFDL0IsU0FBUyxNQUFNMUMsaUJBQWlCLElBQUk7QUFBQTtBQUFBLE1BTnRDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxJQU13QztBQUFBLElBRzFDLHVCQUFDLHVCQUFvQixNQUFNSCxXQUFXLFNBQVMsTUFBTUMsYUFBYSxLQUFLLEtBQXZFO0FBQUE7QUFBQTtBQUFBO0FBQUEsV0FBeUU7QUFBQSxPQXZCM0U7QUFBQTtBQUFBO0FBQUE7QUFBQSxTQXdCQTtBQUVKO0FBQUVkLEdBdExJRCxrQkFBMEI7QUFBQSxVQUNiVCxTQUM2Q1Esc0JBQXNCO0FBQUE7QUFBQSxLQUZoRkM7QUF3TE4sZUFBZUE7QUFBaUIsSUFBQTJGO0FBQUEsYUFBQUEsSUFBQSIsIm5hbWVzIjpbInVzZU1lbW8iLCJ1c2VTdGF0ZSIsInVzZUF1dGgiLCJMRVRUSU5HX09GRkVSX1NUQUdFUyIsIlNBTEVfT0ZGRVJfU1RBR0VTIiwiT2ZmZXJCb2FyZCIsIkFwcGxpY2FudE9mZmVyTW9kYWwiLCJBcHBsaWNhbnRPZmZlclVwZGF0ZXMiLCJPZmZlclRocmVhZERpYWxvZyIsIm9mZmVySGFzVW5yZWFkIiwidXNlQWdlbnRQcm90b3R5cGVTdG9yZSIsIlRlbmFudE9mZmVyc1BhZ2UiLCJfcyIsInVzZXIiLCJzdGF0ZSIsIm1vdmVQaXBlbGluZURlYWxTdGFnZSIsInNoYXJlVGVuYW50UGFzc3BvcnQiLCJmaWx0ZXIiLCJzZXRGaWx0ZXIiLCJzZWFyY2giLCJzZXRTZWFyY2giLCJsYXlvdXQiLCJzZXRMYXlvdXQiLCJub3RlIiwic2V0Tm90ZSIsImNvbXBvc2luZyIsInNldENvbXBvc2luZyIsIm1lc3NhZ2VUYXJnZXQiLCJzZXRNZXNzYWdlVGFyZ2V0IiwiZW1haWwiLCJ0b0xvd2VyQ2FzZSIsIml0ZW1zIiwicSIsInRyaW0iLCJzYWxlcyIsInNhbGVPZmZlcnMiLCJvZmZlciIsImJ1eWVyIiwiYnV5ZXJzIiwiZmluZCIsIml0ZW0iLCJpZCIsImJ1eWVySWQiLCJtYXAiLCJwcm9wZXJ0eSIsInByb3BlcnRpZXMiLCJwcm9wZXJ0eUlkIiwic3VtbWFyeUlzc3VlZCIsIkJvb2xlYW4iLCJzYWxlQWdyZWVkSXNzdWVkQXQiLCJzdGFnZUluZGV4Iiwic2VsbGVyRGVjaXNpb24iLCJwZXJzb25EZXRhaWwiLCJjb3VudGVyQW1vdW50IiwidG9Mb2NhbGVTdHJpbmciLCJ0cmFjayIsImFkZHJlc3MiLCJpbWFnZSIsImNvdmVySW1hZ2UiLCJwcmljZUxhYmVsIiwicHJpY2UiLCJvZmZlckFtb3VudCIsInBlcnNvbk5hbWUiLCJhZ2VuY3lQcm9maWxlIiwibmFtZSIsInN0YWdlcyIsImNvbXBsZXRlZCIsIm9uTWVzc2FnZSIsIm9mZmVySWQiLCJvZmZlcktpbmQiLCJwcm9wZXJ0eUFkZHJlc3MiLCJtZXNzYWdlVW5yZWFkIiwib2ZmZXJUaHJlYWRzIiwicmVudGFscyIsInJlbnRhbE9mZmVycyIsImFwcGxpY2FudEVtYWlsIiwiaW52aXRlIiwicGFzc3BvcnRJbnZpdGVzIiwidGVuYW50RW1haWwiLCJhY3Rpb25zIiwic3RhdHVzIiwibGFuZGxvcmREZWNpc2lvbiIsInB1c2giLCJsYWJlbCIsIm9uQ2xpY2siLCJhcHBsaWNhbnROYW1lIiwiY292ZXJlZCIsIlNldCIsInBpcGVsaW5lRGVhbElkIiwiaWRzIiwib3RoZXIiLCJwaXBlbGluZURlYWxzIiwiZGVhbCIsImluY2x1ZGVzIiwic3RhZ2UiLCJjbGllbnRFbWFpbCIsImhhcyIsImNsaWVudE5hbWUiLCJoZWFkbGluZVZhbHVlIiwiTWF0aCIsIm1heCIsImluZGV4T2YiLCJfYyJdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJUZW5hbnRPZmZlcnNQYWdlLnRzeCJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgUmVhY3QsIHsgdXNlTWVtbywgdXNlU3RhdGUgfSBmcm9tICdyZWFjdCc7XHJcbmltcG9ydCB7IHVzZUF1dGggfSBmcm9tICcuLi8uLi8uLi9jb250ZXh0cy9BdXRoQ29udGV4dCc7XHJcbmltcG9ydCB7IExFVFRJTkdfT0ZGRVJfU1RBR0VTLCBTQUxFX09GRkVSX1NUQUdFUywgT2ZmZXJCb2FyZCwgdHlwZSBPZmZlckJvYXJkSXRlbSB9IGZyb20gJy4uLy4uL29mZmVycy9PZmZlckJvYXJkJztcclxuaW1wb3J0IHsgQXBwbGljYW50T2ZmZXJNb2RhbCwgQXBwbGljYW50T2ZmZXJVcGRhdGVzIH0gZnJvbSAnLi4vLi4vb2ZmZXJzL3JvbGVIYW5kb2Zmcyc7XHJcbmltcG9ydCB7IE9mZmVyVGhyZWFkRGlhbG9nLCBvZmZlckhhc1VucmVhZCB9IGZyb20gJy4uLy4uL29mZmVycy9PZmZlclRocmVhZERpYWxvZyc7XHJcbmltcG9ydCB7IHVzZUFnZW50UHJvdG90eXBlU3RvcmUgfSBmcm9tICcuLi8uLi8uLi9zZXJ2aWNlcy9hZ2VudFByb3RvdHlwZVN0b3JlJztcclxuXHJcbmNvbnN0IFRlbmFudE9mZmVyc1BhZ2U6IFJlYWN0LkZDID0gKCkgPT4ge1xyXG4gIGNvbnN0IHsgdXNlciB9ID0gdXNlQXV0aCgpO1xyXG4gIGNvbnN0IHsgc3RhdGUsIG1vdmVQaXBlbGluZURlYWxTdGFnZSwgc2hhcmVUZW5hbnRQYXNzcG9ydCB9ID0gdXNlQWdlbnRQcm90b3R5cGVTdG9yZSgpO1xyXG4gIGNvbnN0IFtmaWx0ZXIsIHNldEZpbHRlcl0gPSB1c2VTdGF0ZTwnYWxsJyB8ICdwcm9ncmVzcycgfCAnY29tcGxldGVkJz4oJ2FsbCcpO1xyXG4gIGNvbnN0IFtzZWFyY2gsIHNldFNlYXJjaF0gPSB1c2VTdGF0ZSgnJyk7XHJcbiAgY29uc3QgW2xheW91dCwgc2V0TGF5b3V0XSA9IHVzZVN0YXRlPCdncmlkJyB8ICdsaXN0Jz4oJ2dyaWQnKTtcclxuICBjb25zdCBbbm90ZSwgc2V0Tm90ZV0gPSB1c2VTdGF0ZTxzdHJpbmcgfCBudWxsPihudWxsKTtcclxuICBjb25zdCBbY29tcG9zaW5nLCBzZXRDb21wb3NpbmddID0gdXNlU3RhdGUoZmFsc2UpO1xyXG4gIGNvbnN0IFttZXNzYWdlVGFyZ2V0LCBzZXRNZXNzYWdlVGFyZ2V0XSA9IHVzZVN0YXRlPHsgb2ZmZXJJZDogc3RyaW5nOyBvZmZlcktpbmQ6ICdzYWxlJyB8ICdyZW50JzsgcHJvcGVydHlBZGRyZXNzOiBzdHJpbmcgfSB8IG51bGw+KG51bGwpO1xyXG4gIGNvbnN0IGVtYWlsID0gdXNlcj8uZW1haWw/LnRvTG93ZXJDYXNlKCkgfHwgJyc7XHJcblxyXG4gIGNvbnN0IGl0ZW1zID0gdXNlTWVtbygoKSA9PiB7XHJcbiAgICBjb25zdCBxID0gc2VhcmNoLnRyaW0oKS50b0xvd2VyQ2FzZSgpO1xyXG4gICAgY29uc3Qgc2FsZXM6IE9mZmVyQm9hcmRJdGVtW10gPSBzdGF0ZS5zYWxlT2ZmZXJzXHJcbiAgICAgIC5maWx0ZXIoKG9mZmVyKSA9PiB7XHJcbiAgICAgICAgY29uc3QgYnV5ZXIgPSBzdGF0ZS5idXllcnMuZmluZCgoaXRlbSkgPT4gaXRlbS5pZCA9PT0gb2ZmZXIuYnV5ZXJJZCk7XHJcbiAgICAgICAgcmV0dXJuIGJ1eWVyPy5lbWFpbD8udG9Mb3dlckNhc2UoKSA9PT0gZW1haWw7XHJcbiAgICAgIH0pXHJcbiAgICAgIC5tYXAoKG9mZmVyKSA9PiB7XHJcbiAgICAgICAgY29uc3QgcHJvcGVydHkgPSBzdGF0ZS5wcm9wZXJ0aWVzLmZpbmQoKGl0ZW0pID0+IGl0ZW0uaWQgPT09IG9mZmVyLnByb3BlcnR5SWQpO1xyXG4gICAgICAgIGNvbnN0IHN1bW1hcnlJc3N1ZWQgPSBCb29sZWFuKG9mZmVyLnNhbGVBZ3JlZWRJc3N1ZWRBdCk7XHJcbiAgICAgICAgY29uc3Qgc3RhZ2VJbmRleCA9IHN1bW1hcnlJc3N1ZWQgfHwgb2ZmZXIuc2VsbGVyRGVjaXNpb24gPT09ICdhY2NlcHRlZCcgPyAzIDogb2ZmZXIuc2VsbGVyRGVjaXNpb24gPT09ICd3YWl0aW5nX3NlbGxlcicgfHwgb2ZmZXIuc2VsbGVyRGVjaXNpb24gPT09ICdkZWNsaW5lZCcgPyAyIDogMDtcclxuICAgICAgICBjb25zdCBwZXJzb25EZXRhaWwgPSBzdW1tYXJ5SXNzdWVkXHJcbiAgICAgICAgICA/ICdTYWxlIGFncmVlZCdcclxuICAgICAgICAgIDogb2ZmZXIuc2VsbGVyRGVjaXNpb24gPT09ICdhY2NlcHRlZCdcclxuICAgICAgICAgICAgPyAnTGFuZGxvcmQgYWNjZXB0ZWQuIFlvdXIgYWdlbnQgaXMgaXNzdWluZyB0aGUgc3VtbWFyeS4nXHJcbiAgICAgICAgICAgIDogb2ZmZXIuc2VsbGVyRGVjaXNpb24gPT09ICdkZWNsaW5lZCdcclxuICAgICAgICAgICAgICA/IG9mZmVyLmNvdW50ZXJBbW91bnRcclxuICAgICAgICAgICAgICAgID8gYExhbmRsb3JkIGFza2VkIGZvciDCoyR7b2ZmZXIuY291bnRlckFtb3VudC50b0xvY2FsZVN0cmluZygpfWBcclxuICAgICAgICAgICAgICAgIDogJ0xhbmRsb3JkIGFza2VkIGZvciBtb3JlJ1xyXG4gICAgICAgICAgICAgIDogb2ZmZXIuc2VsbGVyRGVjaXNpb24gPT09ICd3YWl0aW5nX3NlbGxlcidcclxuICAgICAgICAgICAgICAgID8gJ1dpdGggdGhlIGxhbmRsb3JkJ1xyXG4gICAgICAgICAgICAgICAgOiAnV2FpdGluZyBvbiB5b3VyIGFnZW50JztcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgaWQ6IG9mZmVyLmlkLFxyXG4gICAgICAgICAgdHJhY2s6ICdzYWxlcycgYXMgY29uc3QsXHJcbiAgICAgICAgICBhZGRyZXNzOiBwcm9wZXJ0eT8uYWRkcmVzcyB8fCAnUHJvcGVydHknLFxyXG4gICAgICAgICAgaW1hZ2U6IHByb3BlcnR5Py5jb3ZlckltYWdlLFxyXG4gICAgICAgICAgcHJpY2VMYWJlbDogJ1lvdXIgb2ZmZXInLFxyXG4gICAgICAgICAgcHJpY2U6IGDCoyR7b2ZmZXIub2ZmZXJBbW91bnQudG9Mb2NhbGVTdHJpbmcoKX1gLFxyXG4gICAgICAgICAgcGVyc29uTmFtZTogc3RhdGUuYWdlbmN5UHJvZmlsZS5uYW1lLFxyXG4gICAgICAgICAgcGVyc29uRGV0YWlsLFxyXG4gICAgICAgICAgc3RhZ2VzOiBTQUxFX09GRkVSX1NUQUdFUyxcclxuICAgICAgICAgIHN0YWdlSW5kZXgsXHJcbiAgICAgICAgICBjb21wbGV0ZWQ6IHN1bW1hcnlJc3N1ZWQsXHJcbiAgICAgICAgICBvbk1lc3NhZ2U6ICgpID0+IHNldE1lc3NhZ2VUYXJnZXQoeyBvZmZlcklkOiBvZmZlci5pZCwgb2ZmZXJLaW5kOiAnc2FsZScsIHByb3BlcnR5QWRkcmVzczogcHJvcGVydHk/LmFkZHJlc3MgfHwgJ1Byb3BlcnR5JyB9KSxcclxuICAgICAgICAgIG1lc3NhZ2VVbnJlYWQ6IG9mZmVySGFzVW5yZWFkKHN0YXRlLm9mZmVyVGhyZWFkcywgb2ZmZXIuaWQsICdhcHBsaWNhbnQnKSxcclxuICAgICAgICB9O1xyXG4gICAgICB9KTtcclxuXHJcbiAgICBjb25zdCByZW50YWxzOiBPZmZlckJvYXJkSXRlbVtdID0gc3RhdGUucmVudGFsT2ZmZXJzXHJcbiAgICAgIC5maWx0ZXIoKG9mZmVyKSA9PiBvZmZlci5hcHBsaWNhbnRFbWFpbC50b0xvd2VyQ2FzZSgpID09PSBlbWFpbClcclxuICAgICAgLm1hcCgob2ZmZXIpID0+IHtcclxuICAgICAgICBjb25zdCBwcm9wZXJ0eSA9IHN0YXRlLnByb3BlcnRpZXMuZmluZCgoaXRlbSkgPT4gaXRlbS5pZCA9PT0gb2ZmZXIucHJvcGVydHlJZCk7XHJcbiAgICAgICAgY29uc3QgaW52aXRlID0gc3RhdGUucGFzc3BvcnRJbnZpdGVzLmZpbmQoXHJcbiAgICAgICAgICAoaXRlbSkgPT4gaXRlbS5wcm9wZXJ0eUlkID09PSBvZmZlci5wcm9wZXJ0eUlkICYmIGl0ZW0udGVuYW50RW1haWwudG9Mb3dlckNhc2UoKSA9PT0gZW1haWwsXHJcbiAgICAgICAgKTtcclxuICAgICAgICBjb25zdCBhY3Rpb25zID0gW107XHJcbiAgICAgICAgaWYgKGludml0ZSAmJiBpbnZpdGUuc3RhdHVzICE9PSAnc2hhcmVkJyAmJiBvZmZlci5sYW5kbG9yZERlY2lzaW9uID09PSAnbm90X3NlbnQnKSB7XHJcbiAgICAgICAgICBhY3Rpb25zLnB1c2goe1xyXG4gICAgICAgICAgICBsYWJlbDogJ1NoYXJlIHBhc3Nwb3J0JyxcclxuICAgICAgICAgICAgb25DbGljazogKCkgPT4ge1xyXG4gICAgICAgICAgICAgIHNoYXJlVGVuYW50UGFzc3BvcnQoe1xyXG4gICAgICAgICAgICAgICAgYXBwbGljYW50TmFtZTogdXNlcj8ubmFtZSB8fCBvZmZlci5hcHBsaWNhbnROYW1lLFxyXG4gICAgICAgICAgICAgICAgYXBwbGljYW50RW1haWw6IGVtYWlsLFxyXG4gICAgICAgICAgICAgICAgcHJvcGVydHlJZDogb2ZmZXIucHJvcGVydHlJZCxcclxuICAgICAgICAgICAgICB9KTtcclxuICAgICAgICAgICAgICBzZXROb3RlKCdQYXNzcG9ydCBzaGFyZWQuIFlvdXIgYWdlbnQgY2FuIHNlbmQgdGhlIHJlbnQgdG8gdGhlIGxhbmRsb3JkLicpO1xyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgfSk7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGNvbnN0IHN0YWdlSW5kZXggPSBvZmZlci5sYW5kbG9yZERlY2lzaW9uID09PSAnYWNjZXB0ZWQnID8gMyA6IG9mZmVyLmxhbmRsb3JkRGVjaXNpb24gPT09ICd3YWl0aW5nX2xhbmRsb3JkJyB8fCBvZmZlci5sYW5kbG9yZERlY2lzaW9uID09PSAnY291bnRlcmVkJyA/IDIgOiBpbnZpdGU/LnN0YXR1cyA9PT0gJ3NoYXJlZCcgPyAxIDogMDtcclxuICAgICAgICBjb25zdCBwZXJzb25EZXRhaWwgPSBvZmZlci5sYW5kbG9yZERlY2lzaW9uID09PSAnYWNjZXB0ZWQnXHJcbiAgICAgICAgICA/ICdMYW5kbG9yZCBhY2NlcHRlZCB0aGlzIHJlbnQnXHJcbiAgICAgICAgICA6IG9mZmVyLmxhbmRsb3JkRGVjaXNpb24gPT09ICdjb3VudGVyZWQnXHJcbiAgICAgICAgICAgID8gYExhbmRsb3JkIGFza2VkIGZvciDCoyR7KG9mZmVyLmNvdW50ZXJBbW91bnQgfHwgb2ZmZXIub2ZmZXJBbW91bnQpLnRvTG9jYWxlU3RyaW5nKCl9IGEgbW9udGhgXHJcbiAgICAgICAgICAgIDogb2ZmZXIubGFuZGxvcmREZWNpc2lvbiA9PT0gJ3dhaXRpbmdfbGFuZGxvcmQnXHJcbiAgICAgICAgICAgICAgPyAnV2l0aCB0aGUgbGFuZGxvcmQnXHJcbiAgICAgICAgICAgICAgOiBpbnZpdGU/LnN0YXR1cyA9PT0gJ3NoYXJlZCdcclxuICAgICAgICAgICAgICAgID8gJ1Bhc3Nwb3J0IHNoYXJlZC4gV2FpdGluZyBvbiB5b3VyIGFnZW50LidcclxuICAgICAgICAgICAgICAgIDogJ1dhaXRpbmcgb24geW91ciBhZ2VudCc7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgIGlkOiBvZmZlci5pZCxcclxuICAgICAgICAgIHRyYWNrOiAnbGV0dGluZ3MnIGFzIGNvbnN0LFxyXG4gICAgICAgICAgYWRkcmVzczogcHJvcGVydHk/LmFkZHJlc3MgfHwgJ1Byb3BlcnR5JyxcclxuICAgICAgICAgIGltYWdlOiBwcm9wZXJ0eT8uY292ZXJJbWFnZSxcclxuICAgICAgICAgIHByaWNlTGFiZWw6ICdZb3VyIHJlbnQgb2ZmZXInLFxyXG4gICAgICAgICAgcHJpY2U6IGDCoyR7b2ZmZXIub2ZmZXJBbW91bnQudG9Mb2NhbGVTdHJpbmcoKX0vbW9gLFxyXG4gICAgICAgICAgcGVyc29uTmFtZTogc3RhdGUuYWdlbmN5UHJvZmlsZS5uYW1lLFxyXG4gICAgICAgICAgcGVyc29uRGV0YWlsLFxyXG4gICAgICAgICAgc3RhZ2VzOiBMRVRUSU5HX09GRkVSX1NUQUdFUyxcclxuICAgICAgICAgIHN0YWdlSW5kZXgsXHJcbiAgICAgICAgICBjb21wbGV0ZWQ6IG9mZmVyLmxhbmRsb3JkRGVjaXNpb24gPT09ICdhY2NlcHRlZCcsXHJcbiAgICAgICAgICBhY3Rpb25zLFxyXG4gICAgICAgICAgb25NZXNzYWdlOiAoKSA9PiBzZXRNZXNzYWdlVGFyZ2V0KHsgb2ZmZXJJZDogb2ZmZXIuaWQsIG9mZmVyS2luZDogJ3JlbnQnLCBwcm9wZXJ0eUFkZHJlc3M6IHByb3BlcnR5Py5hZGRyZXNzIHx8ICdQcm9wZXJ0eScgfSksXHJcbiAgICAgICAgICBtZXNzYWdlVW5yZWFkOiBvZmZlckhhc1VucmVhZChzdGF0ZS5vZmZlclRocmVhZHMsIG9mZmVyLmlkLCAnYXBwbGljYW50JyksXHJcbiAgICAgICAgfTtcclxuICAgICAgfSk7XHJcblxyXG4gICAgY29uc3QgY292ZXJlZCA9IG5ldyBTZXQoc3RhdGUucmVudGFsT2ZmZXJzLmZpbHRlcigob2ZmZXIpID0+IG9mZmVyLmFwcGxpY2FudEVtYWlsLnRvTG93ZXJDYXNlKCkgPT09IGVtYWlsKS5tYXAoKG9mZmVyKSA9PiBvZmZlci5waXBlbGluZURlYWxJZCkpO1xyXG4gICAgY29uc3QgaWRzID0gWydhcHBsaWNhdGlvbl9yZWNlaXZlZCcsICdwYXNzcG9ydF92ZXJpZmljYXRpb24nLCAnYWdyZWVtZW50X3NhZmV0eV9nYXRlJywgJ21vdmVfaW5fcmVhZHknXTtcclxuICAgIGNvbnN0IG90aGVyOiBPZmZlckJvYXJkSXRlbVtdID0gc3RhdGUucGlwZWxpbmVEZWFsc1xyXG4gICAgICAuZmlsdGVyKChkZWFsKSA9PiBkZWFsLnRyYWNrID09PSAnbGV0dGluZ3MnICYmIGlkcy5pbmNsdWRlcyhkZWFsLnN0YWdlKSAmJiBkZWFsLmNsaWVudEVtYWlsPy50b0xvd2VyQ2FzZSgpID09PSBlbWFpbCAmJiAhY292ZXJlZC5oYXMoZGVhbC5pZCkpXHJcbiAgICAgIC5tYXAoKGRlYWwpID0+IHtcclxuICAgICAgICBjb25zdCBwcm9wZXJ0eSA9IHN0YXRlLnByb3BlcnRpZXMuZmluZCgoaXRlbSkgPT4gaXRlbS5pZCA9PT0gZGVhbC5wcm9wZXJ0eUlkKTtcclxuICAgICAgICBjb25zdCBhY3Rpb25zID0gW107XHJcbiAgICAgICAgaWYgKGRlYWwuc3RhZ2UgPT09ICdwYXNzcG9ydF92ZXJpZmljYXRpb24nKSB7XHJcbiAgICAgICAgICBhY3Rpb25zLnB1c2goe1xyXG4gICAgICAgICAgICBsYWJlbDogJ1NoYXJlIHBhc3Nwb3J0JyxcclxuICAgICAgICAgICAgb25DbGljazogKCkgPT4ge1xyXG4gICAgICAgICAgICAgIHNoYXJlVGVuYW50UGFzc3BvcnQoe1xyXG4gICAgICAgICAgICAgICAgYXBwbGljYW50TmFtZTogdXNlcj8ubmFtZSB8fCBkZWFsLmNsaWVudE5hbWUsXHJcbiAgICAgICAgICAgICAgICBhcHBsaWNhbnRFbWFpbDogZW1haWwsXHJcbiAgICAgICAgICAgICAgICBwcm9wZXJ0eUlkOiBkZWFsLnByb3BlcnR5SWQsXHJcbiAgICAgICAgICAgICAgfSk7XHJcbiAgICAgICAgICAgICAgbW92ZVBpcGVsaW5lRGVhbFN0YWdlKGRlYWwuaWQsICduZXh0Jyk7XHJcbiAgICAgICAgICAgICAgc2V0Tm90ZSgnUGFzc3BvcnQgc2hhcmVkLiBZb3VyIGFnZW50IGNhbiBjb250aW51ZSB0aGUgYWdyZWVtZW50LicpO1xyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgfSk7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGlmIChkZWFsLnN0YWdlID09PSAnYWdyZWVtZW50X3NhZmV0eV9nYXRlJykge1xyXG4gICAgICAgICAgYWN0aW9ucy5wdXNoKHtcclxuICAgICAgICAgICAgbGFiZWw6ICdDb25maXJtIGFncmVlbWVudCcsXHJcbiAgICAgICAgICAgIG9uQ2xpY2s6ICgpID0+IHtcclxuICAgICAgICAgICAgICBtb3ZlUGlwZWxpbmVEZWFsU3RhZ2UoZGVhbC5pZCwgJ25leHQnKTtcclxuICAgICAgICAgICAgICBzZXROb3RlKCdBZ3JlZW1lbnQgY29uZmlybWVkLiBNb3ZlLWluIGlzIHJlYWR5LicpO1xyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgfSk7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiB7XHJcbiAgICAgICAgICBpZDogZGVhbC5pZCxcclxuICAgICAgICAgIHRyYWNrOiAnbGV0dGluZ3MnIGFzIGNvbnN0LFxyXG4gICAgICAgICAgYWRkcmVzczogcHJvcGVydHk/LmFkZHJlc3MgfHwgJ1Byb3BlcnR5JyxcclxuICAgICAgICAgIGltYWdlOiBwcm9wZXJ0eT8uY292ZXJJbWFnZSxcclxuICAgICAgICAgIHByaWNlTGFiZWw6ICdBZ3JlZWQgcmVudCcsXHJcbiAgICAgICAgICBwcmljZTogYMKjJHtkZWFsLmhlYWRsaW5lVmFsdWUudG9Mb2NhbGVTdHJpbmcoKX0vbW9gLFxyXG4gICAgICAgICAgcGVyc29uTmFtZTogZGVhbC5jbGllbnROYW1lLFxyXG4gICAgICAgICAgcGVyc29uRGV0YWlsOiBkZWFsLnN0YWdlID09PSAnbW92ZV9pbl9yZWFkeScgPyAnTW92ZS1pbiByZWFkeScgOiAnWW91ciBhcHBsaWNhdGlvbicsXHJcbiAgICAgICAgICBzdGFnZXM6IExFVFRJTkdfT0ZGRVJfU1RBR0VTLFxyXG4gICAgICAgICAgc3RhZ2VJbmRleDogTWF0aC5tYXgoMCwgaWRzLmluZGV4T2YoZGVhbC5zdGFnZSkpLFxyXG4gICAgICAgICAgY29tcGxldGVkOiBkZWFsLnN0YWdlID09PSAnbW92ZV9pbl9yZWFkeScsXHJcbiAgICAgICAgICBhY3Rpb25zLFxyXG4gICAgICAgICAgb25NZXNzYWdlOiAoKSA9PiBzZXRNZXNzYWdlVGFyZ2V0KHsgb2ZmZXJJZDogZGVhbC5pZCwgb2ZmZXJLaW5kOiAncmVudCcsIHByb3BlcnR5QWRkcmVzczogcHJvcGVydHk/LmFkZHJlc3MgfHwgJ1Byb3BlcnR5JyB9KSxcclxuICAgICAgICAgIG1lc3NhZ2VVbnJlYWQ6IG9mZmVySGFzVW5yZWFkKHN0YXRlLm9mZmVyVGhyZWFkcywgZGVhbC5pZCwgJ2FwcGxpY2FudCcpLFxyXG4gICAgICAgIH07XHJcbiAgICAgIH0pO1xyXG5cclxuICAgIHJldHVybiBbLi4uc2FsZXMsIC4uLnJlbnRhbHMsIC4uLm90aGVyXS5maWx0ZXIoKGl0ZW0pID0+IHtcclxuICAgICAgaWYgKGZpbHRlciA9PT0gJ3Byb2dyZXNzJyAmJiBpdGVtLmNvbXBsZXRlZCkgcmV0dXJuIGZhbHNlO1xyXG4gICAgICBpZiAoZmlsdGVyID09PSAnY29tcGxldGVkJyAmJiAhaXRlbS5jb21wbGV0ZWQpIHJldHVybiBmYWxzZTtcclxuICAgICAgaWYgKCFxKSByZXR1cm4gdHJ1ZTtcclxuICAgICAgcmV0dXJuIGl0ZW0uYWRkcmVzcy50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHEpIHx8IGl0ZW0ucGVyc29uTmFtZS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHEpO1xyXG4gICAgfSk7XHJcbiAgfSwgW3N0YXRlLCBmaWx0ZXIsIHNlYXJjaCwgZW1haWwsIHVzZXI/Lm5hbWUsIHNoYXJlVGVuYW50UGFzc3BvcnQsIG1vdmVQaXBlbGluZURlYWxTdGFnZV0pO1xyXG5cclxuICByZXR1cm4gKFxyXG4gICAgPGRpdiBjbGFzc05hbWU9XCJtYXgtdy1bMTEyMHB4XSBteC1hdXRvIHB4LTQgc206cHgtNiBweS02IHNwYWNlLXktNCBmb250LW51bml0by1zYW5zXCI+XHJcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVwiZmxleCBmbGV4LXdyYXAgaXRlbXMtc3RhcnQganVzdGlmeS1iZXR3ZWVuIGdhcC0zXCI+XHJcbiAgICAgICAgPGRpdj5cclxuICAgICAgICAgIDxoMSBjbGFzc05hbWU9XCJmb250LWFyY2hpdm8gdGV4dC1bMjhweF0gZm9udC1ib2xkIHRleHQtc2xhdGUtOTAwIHRyYWNraW5nLXRpZ2h0XCI+T2ZmZXJzICYgYXBwbGljYXRpb25zPC9oMT5cclxuICAgICAgICAgIDxwIGNsYXNzTmFtZT1cImZvbnQtbnVuaXRvLXNhbnMgdGV4dC1zbSB0ZXh0LXNsYXRlLTUwMCBtdC0xXCI+QW4gb2ZmZXIgc3RhcnRzIGhlcmUsIGdvZXMgdG8geW91ciBhZ2VudCwgdGhlbiB0byB0aGUgbGFuZGxvcmQuIFlvdSB3aWxsIHNlZSBlYWNoIGRlY2lzaW9uIG9uIHRoaXMgcGFnZS48L3A+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgb25DbGljaz17KCkgPT4gc2V0Q29tcG9zaW5nKHRydWUpfSBjbGFzc05hbWU9XCJtaW4taC1bNDRweF0gcHgtNSByb3VuZGVkLWZ1bGwgYmctWyNEQzVGMTJdIHRleHQtd2hpdGUgZm9udC1hcmNoaXZvIHRleHQtc20gZm9udC1zZW1pYm9sZFwiPlxyXG4gICAgICAgICAgTWFrZSBhbiBvZmZlclxyXG4gICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICA8L2Rpdj5cclxuICAgICAgPEFwcGxpY2FudE9mZmVyVXBkYXRlcyAvPlxyXG4gICAgICB7bm90ZSAmJiA8cCBjbGFzc05hbWU9XCJyb3VuZGVkLXhsIGJnLWVtZXJhbGQtNTAgYm9yZGVyIGJvcmRlci1lbWVyYWxkLTIwMCBweC00IHB5LTMgdGV4dC1zbSB0ZXh0LWVtZXJhbGQtOTAwXCI+e25vdGV9PC9wPn1cclxuICAgICAgPE9mZmVyQm9hcmQgaXRlbXM9e2l0ZW1zfSBmaWx0ZXI9e2ZpbHRlcn0gb25GaWx0ZXI9e3NldEZpbHRlcn0gc2VhcmNoPXtzZWFyY2h9IG9uU2VhcmNoPXtzZXRTZWFyY2h9IGxheW91dD17bGF5b3V0fSBvbkxheW91dD17c2V0TGF5b3V0fSAvPlxyXG4gICAgICB7bWVzc2FnZVRhcmdldCAmJiAoXHJcbiAgICAgICAgPE9mZmVyVGhyZWFkRGlhbG9nXHJcbiAgICAgICAgICB2aWV3ZXI9XCJhcHBsaWNhbnRcIlxyXG4gICAgICAgICAgc2VuZGVyTmFtZT17dXNlcj8ubmFtZSB8fCAnQXBwbGljYW50J31cclxuICAgICAgICAgIG9mZmVySWQ9e21lc3NhZ2VUYXJnZXQub2ZmZXJJZH1cclxuICAgICAgICAgIG9mZmVyS2luZD17bWVzc2FnZVRhcmdldC5vZmZlcktpbmR9XHJcbiAgICAgICAgICBwcm9wZXJ0eUFkZHJlc3M9e21lc3NhZ2VUYXJnZXQucHJvcGVydHlBZGRyZXNzfVxyXG4gICAgICAgICAgb25DbG9zZT17KCkgPT4gc2V0TWVzc2FnZVRhcmdldChudWxsKX1cclxuICAgICAgICAvPlxyXG4gICAgICApfVxyXG4gICAgICA8QXBwbGljYW50T2ZmZXJNb2RhbCBvcGVuPXtjb21wb3Npbmd9IG9uQ2xvc2U9eygpID0+IHNldENvbXBvc2luZyhmYWxzZSl9IC8+XHJcbiAgICA8L2Rpdj5cclxuICApO1xyXG59O1xyXG5cclxuZXhwb3J0IGRlZmF1bHQgVGVuYW50T2ZmZXJzUGFnZTtcclxuIl0sImZpbGUiOiJDOi9Vc2Vycy9FU01JUyAyNjAxL0RvY3VtZW50cy9HaXRIdWIvcHJvcHRpaS1yMS4xYS9zcmMvY29tcG9uZW50cy9kYXNoYm9hcmQvc2VjdGlvbnMvVGVuYW50T2ZmZXJzUGFnZS50c3gifQ==