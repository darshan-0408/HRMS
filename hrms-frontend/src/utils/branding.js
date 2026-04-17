export const updateDocumentBranding = (tenantCode, logoUrl) => {
  if (tenantCode) {
    document.title = `${tenantCode} HRMS`;
  } else {
    document.title = 'HRMS Workspace';
  }

  let link = document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }

  if (logoUrl) {
    link.href = logoUrl;
  } else {
    link.href = '/vite.svg'; // Default fallback
  }
};
