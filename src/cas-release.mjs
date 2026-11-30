/** Creation can be disabled without removing any saved library or residents.
 * Existing admitted people retain their normal renderer in either mode.
 */
export const CAS_RELEASE_ENABLED=true;
export function casCreationEnabled(search=''){
 return CAS_RELEASE_ENABLED&&new URLSearchParams(search).get('cas')!=='off';
}
