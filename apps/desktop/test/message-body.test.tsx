// @vitest-environment jsdom
import {render,screen,cleanup} from '@testing-library/react';
import {afterEach,it,expect} from 'vitest';
import {MessageBody} from '../src/renderer/components/message-body.js';
afterEach(cleanup);
it('formats paragraphs and fenced code while keeping markup inert',()=>{
const {container}=render(<MessageBody text={'Plán\n\n```html\n<script>alert(1)</script>\n```\n\nHotovo'}/>);
expect(container.querySelectorAll('p')).toHaveLength(2);expect(container.querySelectorAll('pre code')).toHaveLength(1);expect(container.querySelector('script')).toBeNull();expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
});
