import re

with open('/home/solomon/gaz-point/app/_components/vendor/ManualPaymentModal.tsx', 'r') as f:
    content = f.read()

lines = content.split('\n')

# Track tag nesting
tag_stack = []
tag_pattern = r'</?[a-zA-Z][a-zA-Z0-9]*'

for i, line in enumerate(lines):
    # Find all opening and closing tags in the line
    tags = re.findall(tag_pattern, line)
    for tag in tags:
        if tag.startswith('</'):
            # Closing tag
            tag_name = tag[2:]
            if tag_stack and tag_stack[-1] == tag_name:
                tag_stack.pop()
            else:
                print(f'Line {i+1}: MISMATCH - expected </{tag_stack[-1] if tag_stack else "nothing"}> but got </{tag_name}> - stack: {tag_stack}')
        else:
            # Opening tag (skip self-closing like <br/>)
            if not tag.endswith('/>'):
                tag_stack.append(tag)
                if len(tag_stack) <= 8:
                    print(f'Line {i+1}: Opened <{tag}> - stack: {[t for t in tag_stack]}')
                else:
                    print(f'Line {i+1}: Opened <{tag}> - stack size: {len(tag_stack)}')

print(f'\nFinal stack size: {len(tag_stack)}')
if tag_stack:
    print(f'Final stack: {tag_stack}')