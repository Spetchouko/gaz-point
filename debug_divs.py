with open('/home/solomon/gaz-point/app/_components/vendor/ManualPaymentModal.tsx', 'r') as f:
    content = f.read()

lines = content.split('\n')

# Count all open and close div tags in the entire file
open_divs = 0
close_divs = 0
for i, line in enumerate(lines):
    open_divs += line.count('<div')
    close_divs += line.count('</div>')
    
print(f'Total <div> openings: {open_divs}')
print(f'Total </div> closings: {close_divs}')
print(f'Balance: {open_divs - close_divs}')

# Also count other common JSX tags
for tag in ['<Card', '<CardContent', '<p', '<h2', '<div', '<Button', '<select', '<option', '<Input', '<Label']:
    opens = sum(line.count(tag) for line in lines)
    closings = sum(line.count(f'</{tag[1:]}>') for line in lines if f'</{tag[1:]}>' in line)
    print(f'{tag}: opens={opens}, closings={closings}, balance={opens - closings}')