const provider = {
  id: 'sample-tool', name: 'Sample Tool', scheme: 'sample-tool', type: 'tool', pluginUiVersion: 2,
  preferredLocation: 'dialog', capabilities: { readonly: true, no_stream: true, preferredViewMode: 'normal' },
  getCommands() { return [
    { id: 'sample-tool.open', label: 'Sample Tool: Open example', shortLabel: 'Open example', icon: 'chip', execute: async () => API.appAPI.showDialog(id) }
  ]; },
  async getUI() { return [
    { type: 'header', id: 'sample-header', title: 'Sample Tool', subtitle: 'Host-rendered commands and actions' },
    { type: 'notice', id: 'sample-explanation', tone: 'info', content: 'This example reports simulated progress. It does not measure CPU, memory, or system health.' },
    { type: 'button', id: 'sample-run', label: 'Run progress example', actionId: 'sample-tool.run', variant: 'primary' }
  ]; },
  async handleUIAction(actionId) {
    if (actionId !== 'sample-tool.run') return false;
    API.appAPI.showProgress('Sample progress', 50);
    await new Promise(resolve => setTimeout(resolve, 500));
    API.appAPI.showProgress('Sample complete', 100);
    return true;
  }
};
self.provider = provider;
return provider;
