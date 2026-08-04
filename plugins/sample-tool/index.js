const provider = {
    name: 'Sample Tool Plugin',
    id: 'sample-tool',
    scheme: 'sample-tool',
    type: 'tool',
    icon: 'chip',
    version: '1.0.0',
    author: 'Sterling',
    description: 'A sample tool to verify Dialog and Dashboard features.',
    preferredLocation: 'dialog',
    
    getConfigSchema: async () => [
        { id: 'endpoint', type: 'text', label: 'Service Endpoint', defaultValue: 'https://api.example.com' },
        { id: 'debugMode', type: 'boolean', label: 'Enable Debug Logging', defaultValue: true }
    ],
    
    getCommands: async () => [
        {
            id: 'sample-tool.hello',
            label: 'Show Hello Toast',
            icon: 'chip',
            execute: async () => {
                API.log("Hello command executed");
                API.appAPI.showProgress("Hello from Sample Tool!", 100);
            }
        },
        {
            id: 'sample-tool.open_dialog',
            label: 'Open Tool Dialog',
            icon: 'box',
            execute: async () => {
                // This will be handled by the app via mc:open-tool-dialog event via appAPI
                API.appAPI.showDialog(id);
            }
        }
    ],

    getUI: async () => [
        { type: 'header', id: 'h1', title: 'System Diagnostics', subtitle: 'Real-time tool telemetry' },
        { 
            type: 'group', 
            id: 'g1', 
            children: [
                { type: 'text', id: 'stat1', content: 'CPU: 12%', style: 'hint' },
                { type: 'text', id: 'stat2', content: 'MEM: 1.2GB', style: 'hint' }
            ]
        },
        { type: 'button', id: 'btn_diag', label: 'Run Diagnostics', actionId: 'run_diag', variant: 'primary' }
    ],

    handleUIAction: async (actionId, data) => {
        API.log(`Tool Action: ${actionId}`);
        if (actionId === 'run_diag') {
            API.appAPI.showProgress("Running Diag...", 50);
            await new Promise(r => setTimeout(r, 800));
            API.appAPI.showProgress("Diag Complete", 100);
        }
    }
};

self.provider = provider;
return provider;
