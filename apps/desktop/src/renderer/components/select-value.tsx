import {createElement} from 'react';
/** Native customizable select keeps selection and keyboard handling in Chromium. */
export function SelectValue(){
 if(!globalThis.CSS?.supports?.('appearance','base-select'))return null;
 return createElement('button',{type:'button',className:'select-value',tabIndex:-1},createElement('selectedcontent'));
}
