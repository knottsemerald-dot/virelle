/** Match server reroll semantics in one backward pass, including hidden rows. */
export function buildRerollCounts(messages: readonly {id:string;deleted_at?:unknown}[]): Map<string,number> {
 const counts=new Map<string,number>(); let count=0;
 for(let i=messages.length-1;i>=0;i--){const m=messages[i];if(!m.deleted_at&&!m.id.startsWith('cmd-'))count++;counts.set(m.id,count);}
 return counts;
}
