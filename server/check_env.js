const keys = Object.keys(process.env).filter(k => k.toLowerCase().includes('key') || k.toLowerCase().includes('nvidia') || k.toLowerCase().includes('api'));
console.log('Environment keys related to API/NVIDIA:', keys);
console.log('NVIDIA_API_KEY exists:', !!process.env.NVIDIA_API_KEY);
console.log('OPENAI_API_KEY starts with:', process.env.OPENAI_API_KEY ? process.env.OPENAI_API_KEY.substring(0, 7) : 'none');
process.exit(0);
