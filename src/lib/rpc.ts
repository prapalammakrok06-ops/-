export async function callRPC<T = any>(functionName: string, ...args: any[]): Promise<T> {
  try {
    const response = await fetch("/api/rpc", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ functionName, args }),
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    if (data.success === false) {
      throw new Error(data.error || "Unknown RPC Error");
    }
    
    return data.result as T;
  } catch (err: any) {
    console.error(`RPC call failed for ${functionName}:`, err);
    throw err;
  }
}
