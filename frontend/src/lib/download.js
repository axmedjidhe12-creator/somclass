/** RTK Query responseHandler: saves the file; failures are read as usual. */
export const saveAs = (filename) => async (response) => {
  if (!response.ok) return response.json();
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return {};
};

/** Query parameters without the empty ones. */
export const filled = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value));
