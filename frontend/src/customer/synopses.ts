// Match the original copy so edits made in the catalogue always take precedence.
const translations: Record<string, string> = {
  'A former pilot leaves his family behind to search for a new home for humanity.':
    'Một cựu phi công rời xa gia đình, lên đường tìm mái nhà mới cho nhân loại.',
  'A thief who works inside dreams takes on a job that requires planting an idea instead of stealing one.':
    'Một tên trộm chuyên đột nhập giấc mơ nhận nhiệm vụ đặc biệt. Lần này, anh phải gieo một ý tưởng vào tâm trí người khác.',
  'Barbie and Ken travel from Barbieland to the real world, where neither gets quite what they expected.':
    'Barbie và Ken rời Barbieland để đến thế giới thực. Cả hai sớm nhận ra mọi chuyện khác xa tưởng tượng.',
  'A physicist leads the Manhattan Project and faces the consequences of the weapon it creates.':
    'Nhà vật lý dẫn dắt dự án Manhattan phải đối mặt với hệ quả từ chính thứ vũ khí mà dự án tạo ra.',
  'Paul Atreides joins the Fremen and must decide what he is willing to sacrifice to change Arrakis.':
    'Paul Atreides gia nhập người Fremen và phải quyết định mình sẵn lòng hy sinh điều gì để thay đổi Arrakis.',
  'As Riley enters her teens, Anxiety arrives and challenges how her emotions work together.':
    'Khi Riley bước vào tuổi thiếu niên, sự xuất hiện của Lo Âu làm đảo lộn cách các cảm xúc phối hợp với nhau.',
  'Maverick returns to train a new generation of pilots for a mission that pushes them all to their limits.':
    'Maverick trở lại huấn luyện thế hệ phi công mới cho một nhiệm vụ thử thách giới hạn của tất cả.',
  'The surviving Avengers make one last attempt to reverse what Thanos did.':
    'Những Avengers còn sống thực hiện nỗ lực cuối cùng để đảo ngược những gì Thanos đã làm.',
  'A young musician enters the Land of the Dead and learns why his family gave up music.':
    'Một cậu bé mê âm nhạc lạc vào miền đất của người đã khuất và khám phá lý do gia đình từ bỏ âm nhạc.',
  'Batman, Jim Gordon and Harvey Dent confront the Joker as he turns Gotham against itself.':
    'Batman, Jim Gordon và Harvey Dent đối đầu với Joker khi hắn khiến Gotham quay lưng lại với chính mình.',
  'Brooklyn teenager Miles Morales becomes Spider-Man and meets other heroes from across the multiverse.':
    'Thiếu niên Miles Morales ở Brooklyn trở thành Người Nhện và gặp những người hùng đến từ các vũ trụ khác.',
  'Rachel travels to Singapore with her boyfriend and discovers what it means to meet his very wealthy family.':
    'Rachel cùng bạn trai đến Singapore và bất ngờ trước gia thế giàu có của anh.',
  'Members of a struggling family find work in the same wealthy household, where a secret threatens their plans.':
    'Các thành viên trong một gia đình khó khăn lần lượt vào làm cho cùng một nhà giàu. Một bí mật đe dọa phá vỡ kế hoạch của họ.',
  'A trail of riddles leads a young Batman into the corruption at the heart of Gotham.':
    'Chuỗi câu đố dẫn Batman trẻ tuổi đến tận gốc rễ của nạn tham nhũng ở Gotham.',
  'Mario journeys through the Mushroom Kingdom in search of Luigi and runs into Bowser along the way.':
    'Mario băng qua Vương quốc Nấm để tìm Luigi và chạm trán Bowser trên đường đi.',
  'An aspiring actor and a jazz pianist fall for each other while pursuing their careers in Los Angeles.':
    'Một nữ diễn viên trẻ và một nghệ sĩ piano jazz phải lòng nhau trên hành trình theo đuổi sự nghiệp tại Los Angeles.',
  'A laundromat owner discovers thousands of lives she might have lived, just as her family and business reach a crisis.':
    'Giữa lúc gia đình và tiệm giặt gặp khủng hoảng, một phụ nữ khám phá hàng nghìn cuộc đời khác mà mình có thể đã sống.',
  'A weekend with his girlfriend’s family turns sinister as Chris realizes the other guests know more than they let on.':
    'Cuối tuần ở nhà bạn gái trở nên đáng sợ khi Chris nhận ra những vị khách khác biết nhiều hơn họ thể hiện.',
  'A family lives in near silence to avoid creatures that hunt by sound.':
    'Một gia đình sống gần như hoàn toàn trong im lặng để tránh những sinh vật săn mồi bằng âm thanh.',
  'After a death in the family, an artist uncovers disturbing connections between her mother and the events unfolding at home.':
    'Sau một tang lễ, một nữ nghệ sĩ phát hiện mối liên hệ đáng sợ giữa mẹ mình và những chuyện đang diễn ra trong nhà.',
  'Max joins Furiosa on a high-speed escape across a desert ruled by a tyrant.':
    'Max cùng Furiosa chạy trốn trong cuộc truy đuổi tốc độ cao qua sa mạc do một bạo chúa cai trị.',
  'Tim can revisit moments in his own life, but even time travel cannot give him everything he wants.':
    'Tim có thể trở lại những khoảnh khắc đã qua, nhưng ngay cả du hành thời gian cũng không thể cho anh mọi điều mong muốn.',
  'Two teenagers who have never met begin waking up in each other’s lives.':
    'Hai thiếu niên chưa từng gặp nhau bỗng thức dậy trong cuộc sống của người kia.',
  'An ambitious jazz drummer struggles to win the approval of a demanding instructor.':
    'Một tay trống jazz đầy tham vọng nỗ lực giành sự công nhận của người thầy khắt khe.',
  'A concierge and his new lobby boy are drawn into a dispute over a fortune and a valuable painting.':
    'Một quản gia khách sạn và cậu nhân viên mới bị cuốn vào tranh chấp gia sản và một bức tranh quý.',
  'Miles meets a society of Spider-People and challenges its rules about what heroes have to lose.':
    'Miles gặp hội Người Nhện và thách thức những quy tắc về điều mà một người hùng buộc phải hy sinh.',
  'John Wick sees a chance to win his freedom, but taking it means facing the High Table again.':
    'John Wick nhìn thấy cơ hội giành tự do, nhưng để nắm lấy nó, anh phải đối đầu với Hội đồng Tối cao một lần nữa.',
  'Two students in Oz become unlikely friends before the kingdom comes to know them as its most famous witches.':
    'Hai sinh viên xứ Oz trở thành đôi bạn bất ngờ trước khi được cả vương quốc biết đến như những phù thủy nổi tiếng nhất.',
  'Detective Benoit Blanc questions a quarrelsome family after a crime novelist dies at his own estate.':
    'Thám tử Benoit Blanc thẩm vấn một gia đình bất hòa sau cái chết của nhà văn trinh thám tại tư dinh của ông.',
  'A woman and her cat try to cross New York as creatures that hunt by sound invade the city.':
    'Một phụ nữ cùng chú mèo tìm đường băng qua New York khi những sinh vật săn mồi bằng âm thanh tràn vào thành phố.',
};

export const synopsis = (description: string | null, vi: boolean) =>
  description && vi ? (translations[description] ?? description) : description;
