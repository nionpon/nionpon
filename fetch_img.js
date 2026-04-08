const path = "ASSETS/Characters/TFT16_Tristana/Skins/Base/Images/TFT16_Tristana_splash_centered_0.TFT_Set16.tex";
const imgUrl = `https://raw.communitydragon.org/latest/game/${path.toLowerCase().replace('.dds', '.png').replace('.tex', '.png')}`;
console.log("Checking URL:", imgUrl);

fetch(imgUrl)
  .then(res => {
    console.log("Status:", res.status);
    console.log("Content-Type:", res.headers.get('content-type'));
  })
  .catch(console.error);
