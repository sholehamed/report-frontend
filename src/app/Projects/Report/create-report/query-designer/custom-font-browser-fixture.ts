import type {PrintFontDescriptor,PrintFontPreview} from './independent-print-settings';

// Replaced only in the CI workspace by the test fixture generator.
export interface FontBrowserFixture{
 entries:{descriptor:PrintFontDescriptor;preview:PrintFontPreview}[];
}
export function readFontBrowserFixture():FontBrowserFixture|null{return null;}
