# Hướng dẫn tạo bài Reading

Hệ thống hỗ trợ hai dạng bài đọc có chấm điểm tự động. Có thể tạo trực tiếp trong trình soạn thảo hoặc import một hay nhiều khối trong cùng file `.md`/`.txt`.

## Reading – Choose the correct word

```md
## Exercise: READING_CLOZE

Title: My Breakfast
Instruction: Read the passage and choose the correct word for each blank.

### Passage

Every morning, I eat [[B1]]. I drink [[B2]].

### Blanks

#### B1

A. bread
B. water
C. juice
Answer: A
Explanation: Bread is a food.

#### B2

A. rice
B. milk
C. cake
Answer: B
```

Mỗi marker chỉ xuất hiện một lần và phải có đúng một cấu hình cùng ID. Mỗi blank phải có đúng ba lựa chọn A/B/C khác nhau; `Answer` chỉ nhận A, B hoặc C.

## Reading – True or False

```md
## Exercise: READING_TRUE_FALSE

Title: Tom's Kitchen
Instruction: Read the passage and choose True or False.

### Passage

Tom likes cooking with his mother. His mother cooks rice in a pot.

### Statements

#### Q1

Statement: Tom likes cooking with his mother.
Answer: True

#### Q2

Statement: His mother cooks pasta.
Answer: False
Explanation: She cooks rice.
```

`Statement` phải nằm trên một dòng. `Answer` chỉ nhận `True` hoặc `False` và không phân biệt chữ hoa/thường.

## Lưu ý

- File có thể chứa nhiều khối `## Exercise:`; hệ thống kiểm tra toàn bộ trước khi cho phép lưu.
- Passage giữ nguyên ngắt dòng và hỗ trợ UTF-8/BOM, LF hoặc CRLF.
- Cú pháp import cũ bằng khối `````exercise`` vẫn tiếp tục hoạt động, nhưng không trộn hai cú pháp trong cùng một file.
- Sau khi import, luôn kiểm tra preview, bấm **Validate**, lưu nháp rồi mới xuất bản.
- File import chứa đáp án và chỉ dành cho giáo viên. API học sinh không trả đáp án hay giải thích trước khi kết quả được công bố.
