import cartoonImage from '../../assets/me-with-effects.jpg'
import { AboutContent } from '../../data/general'
import { ContactInfo } from '../../components/contact'

export function GeneralInfo() {
  return (
    <div className="aboutPage">
      <div className="aboutText">
        <h1>Hello!</h1>
        <AboutContent />
        <ContactInfo />
      </div>
      <figure className="aboutPhoto">
        <img
          src={cartoonImage}
          alt="Lucas in the mountains"
          className="cartoonPicture"
          loading="lazy"
        />
        <figcaption>A-Basin, Colorado · 2024</figcaption>
      </figure>
    </div>
  )
}
